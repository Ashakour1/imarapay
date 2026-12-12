// Admin console: /admin/merchants and /admin/merchants/:merchantId/users
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, cleanup, client, disconnect, email, files, prisma, signedInStaff, startServer } from "./helpers.js";

let server;
let admin; // a signed-in super admin

before(async () => {
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

const MISSING_ID = "00000000-0000-0000-0000-000000000000";

// Staff add a business with its owner; returns the full detail.
const addBusiness = async (overrides = {}) => {
  const res = await admin.post("/admin/merchants", {
    legalName: "Test Shop Ltd",
    country: "SO",
    businessType: "company",
    ownerName: "Test Owner",
    ownerEmail: email("owner"),
    temporaryPassword: PASSWORD,
    ...overrides,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return (await admin.get(`/admin/merchants/${res.body.id}`)).body;
};

// Gives a business approved copies of every required document (a company needs three).
const approveAllDocuments = (merchantId) =>
  prisma.kybDocument.createMany({
    data: ["registration_cert", "director_id", "proof_of_address"].map((type) => ({
      merchantId, type, fileKey: `${merchantId}/none.pdf`, fileName: `${type}.pdf`, mimeType: "application/pdf", sizeBytes: 10, sha256: "0".repeat(64), status: "approved",
    })),
  });

// Puts a business into the review queue, as if it had submitted its documents.
const submitForReview = (id) => prisma.merchant.update({ where: { id }, data: { kybStatus: "submitted" } });

describe("Who can do what", () => {
  test("signed-out requests are refused, and the old open routes are gone", async () => {
    const anonymous = client(server.base);
    assert.equal((await anonymous.get("/admin/merchants")).status, 401);
    assert.equal((await anonymous.get("/merchants")).status, 404);
    assert.equal((await anonymous.post("/users", {})).status, 404);
  });

  test("support can look but not change", async () => {
    const support = await signedInStaff(server.base, "support");
    const detail = await addBusiness();

    assert.equal((await support.get("/admin/merchants")).status, 200);
    assert.equal((await support.get(`/admin/merchants/${detail.merchant.id}`)).status, 200);
    assert.equal((await support.patch(`/admin/merchants/${detail.merchant.id}`, { tradingName: "Nope" })).status, 403);
  });

  test("only a super admin can delete a business", async () => {
    const compliance = await signedInStaff(server.base, "compliance");
    const detail = await addBusiness();

    const res = await compliance.delete(`/admin/merchants/${detail.merchant.id}`, { confirm: "Test Shop Ltd" });

    assert.equal(res.status, 403);
  });

  test("changes without the CSRF token are refused", async () => {
    const res = await fetch(`${server.base}/admin/merchants`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `imp_staff=${admin.jar.imp_staff}; imp_csrf=${admin.jar.imp_csrf}`, // no X-CSRF-Token header
      },
      body: "{}",
    });
    assert.equal(res.status, 403);
  });
});

describe("Merchants", () => {
  test("adds a business with its owner", async () => {
    const detail = await addBusiness({ country: "so", tradingName: "", ownerIdType: "passport", ownerIdNumber: "P0123456" });

    assert.equal(detail.merchant.country, "SO");
    assert.equal(detail.merchant.tradingName, null, "empty text is stored as no value");
    assert.equal(detail.merchant.status, "pending");
    assert.equal(detail.owner.fullName, "Test Owner");
    assert.equal(detail.owner.email, detail.users[0].email);
    assert.equal(detail.owner.phone, null);
    assert.equal(detail.owner.idType, "passport");
    assert.equal(detail.owner.idNumber, "P0123456");
    assert.equal(detail.owner.idFileName, null);

    const image = new FormData();
    image.set("file", files.png(), "passport.png");
    const uploaded = await admin.post(`/admin/merchants/${detail.merchant.id}/owner/id-image`, image);
    assert.equal(uploaded.status, 200, JSON.stringify(uploaded.body));
    assert.equal(uploaded.body.idFileName, "passport.png");
    assert.equal((await admin.get(`/admin/merchants/${detail.merchant.id}/owner/id-image`)).status, 200);
    assert.equal(detail.users.length, 1);
    assert.equal(detail.users[0].role, "owner");
    assert.equal(detail.users[0].invitePending, false);
    assert.equal(detail.users[0].passwordHash, undefined);
  });

  test("staff can attach verification documents when the business is created", async () => {
    const detail = await addBusiness();
    const idForm = (file = files.pdf()) => {
      const form = new FormData();
      form.set("type", "director_id");
      form.set("file", file, "passport.pdf");
      return form;
    };

    const uploaded = await admin.post(`/admin/merchants/${detail.merchant.id}/documents`, idForm());

    assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
    assert.equal(uploaded.body.type, "director_id");
    assert.equal(uploaded.body.fileName, "passport.pdf");
    assert.equal(uploaded.body.status, "pending");

    const again = await admin.get(`/admin/merchants/${detail.merchant.id}`);
    assert.equal(again.body.documents.length, 1);

    const bad = new FormData();
    bad.set("type", "director_id");
    bad.set("file", files.fakePdf(), "id.pdf");
    assert.equal((await admin.post(`/admin/merchants/${detail.merchant.id}/documents`, bad)).status, 400);

    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.post(`/admin/merchants/${detail.merchant.id}/documents`, idForm())).status, 403);
  });

  test("an owner added without a password is invited", async () => {
    const detail = await addBusiness({ temporaryPassword: "" });
    assert.equal(detail.users[0].invitePending, true);
  });

  test("lists and searches, including by owner email", async () => {
    const ownerEmail = email("findme");
    const detail = await addBusiness({ ownerEmail });

    const res = await admin.get(`/admin/merchants?q=${encodeURIComponent(ownerEmail)}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].id, detail.merchant.id);
    assert.equal(res.body.data[0].ownerEmail, ownerEmail);
  });

  test("a bad id gives 400 and a missing one gives 404", async () => {
    assert.equal((await admin.get("/admin/merchants/not-a-uuid")).status, 400);
    assert.equal((await admin.get(`/admin/merchants/${MISSING_ID}`)).status, 404);
  });

  test("edits business details", async () => {
    const detail = await addBusiness();

    const res = await admin.patch(`/admin/merchants/${detail.merchant.id}`, {
      tradingName: "New Name",
      website: "https://new.so",
      registrationNo: "",
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.tradingName, "New Name");
    assert.equal(res.body.website, "https://new.so");
    assert.equal(res.body.registrationNo, null);
  });

  test("a bad website is refused", async () => {
    const detail = await addBusiness();
    const res = await admin.patch(`/admin/merchants/${detail.merchant.id}`, { website: "not a url" });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.website);
  });
});

describe("Verification decisions", () => {
  test("only a submitted business can be decided", async () => {
    const detail = await addBusiness();
    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/decision`, { decision: "approve" });
    assert.equal(res.status, 400);
  });

  test("approving needs every required document approved", async () => {
    const detail = await addBusiness();
    await submitForReview(detail.merchant.id);

    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/decision`, { decision: "approve" });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /document/);
  });

  test("approving makes a pending business active and emails the owner", async () => {
    const detail = await addBusiness();
    await submitForReview(detail.merchant.id);
    await approveAllDocuments(detail.merchant.id);

    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/decision`, { decision: "approve" });

    assert.equal(res.status, 200);
    assert.equal(res.body.kybStatus, "approved");
    assert.equal(res.body.status, "active");
    assert.ok(res.body.kybReviewedAt);
    const mail = await prisma.emailOutbox.findFirst({ where: { merchantId: detail.merchant.id, template: "kyb_approved" } });
    assert.ok(mail, "owner was emailed");
  });

  test("rejecting needs a note, which the business sees", async () => {
    const detail = await addBusiness();
    await submitForReview(detail.merchant.id);

    const noNote = await admin.post(`/admin/merchants/${detail.merchant.id}/decision`, { decision: "reject" });
    assert.equal(noNote.status, 400);

    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/decision`, { decision: "reject", note: "ID photo is blurry" });
    assert.equal(res.status, 200);
    assert.equal(res.body.kybStatus, "rejected");
    assert.equal(res.body.kybNote, "ID photo is blurry");
    assert.equal(res.body.status, "pending");
  });

  test("the review queue lists submitted businesses", async () => {
    const detail = await addBusiness();
    await submitForReview(detail.merchant.id);

    const res = await admin.get("/admin/merchants?kybStatus=submitted");

    assert.ok(res.body.data.some((m) => m.id === detail.merchant.id));
    assert.ok(res.body.data.every((m) => m.kybStatus === "submitted"));
  });
});

describe("Suspend and reactivate", () => {
  test("suspending needs a reason", async () => {
    const detail = await addBusiness();
    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/status`, { status: "suspended" });
    assert.equal(res.status, 400);
  });

  test("a verified business goes suspended, then back to active", async () => {
    const detail = await addBusiness();
    await prisma.merchant.update({ where: { id: detail.merchant.id }, data: { kybStatus: "approved", status: "active" } });
    const path = `/admin/merchants/${detail.merchant.id}/status`;

    const suspended = await admin.post(path, { status: "suspended", reason: "Chargeback spike" });
    assert.equal(suspended.body.status, "suspended");

    const back = await admin.post(path, { status: "active", reason: "Resolved" });
    assert.equal(back.body.status, "active");
  });

  test("an unverified business returns to pending, not active", async () => {
    const detail = await addBusiness();
    const path = `/admin/merchants/${detail.merchant.id}/status`;

    await admin.post(path, { status: "suspended", reason: "Checking documents" });
    const back = await admin.post(path, { status: "active", reason: "Done" });

    assert.equal(back.body.status, "pending");
  });

  test("only a suspended business can be reactivated", async () => {
    const detail = await addBusiness();
    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/status`, { status: "active", reason: "Why not" });
    assert.equal(res.status, 400);
  });
});

describe("Deleting a business", () => {
  test("the typed name must match", async () => {
    const detail = await addBusiness();
    const res = await admin.delete(`/admin/merchants/${detail.merchant.id}`, { confirm: "Wrong Name" });
    assert.equal(res.status, 400);
  });

  test("deletes the business and its users", async () => {
    const detail = await addBusiness();

    const res = await admin.delete(`/admin/merchants/${detail.merchant.id}`, { confirm: "test shop ltd" });

    assert.equal(res.status, 200);
    assert.equal(res.body.result, "deleted");
    assert.equal((await admin.get(`/admin/merchants/${detail.merchant.id}`)).status, 404);
    assert.equal(await prisma.merchantUser.count({ where: { merchantId: detail.merchant.id } }), 0);
  });
});

describe("A business's users, managed by staff", () => {
  test("adds a user, invited when there's no password", async () => {
    const detail = await addBusiness();

    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/users`, { fullName: "Dev Person", email: email("dev"), role: "developer" });

    assert.equal(res.status, 201);
    assert.equal(res.body.role, "developer");
    assert.equal(res.body.invitePending, true);
  });

  test("a second owner can't be added", async () => {
    const detail = await addBusiness();
    const res = await admin.post(`/admin/merchants/${detail.merchant.id}/users`, { fullName: "Owner Two", email: email("o2"), role: "owner" });
    assert.equal(res.status, 400);
  });

  test("making someone the owner moves ownership", async () => {
    const detail = await addBusiness();
    const base = `/admin/merchants/${detail.merchant.id}/users`;
    const { body: admin2 } = await admin.post(base, { fullName: "Next Owner", email: email("next"), role: "admin", temporaryPassword: PASSWORD });

    const res = await admin.patch(`${base}/${admin2.id}`, { role: "owner" });

    assert.equal(res.status, 200);
    assert.equal(res.body.role, "owner");
    const users = (await admin.get(`/admin/merchants/${detail.merchant.id}`)).body.users;
    assert.equal(users.filter((t) => t.role === "owner").length, 1, "still exactly one owner");
    assert.equal(users.find((t) => t.id === detail.users[0].id).role, "admin", "old owner became an admin");
  });

  test("an invited user can't become the owner", async () => {
    const detail = await addBusiness();
    const base = `/admin/merchants/${detail.merchant.id}/users`;
    const { body: invited } = await admin.post(base, { fullName: "Invited", email: email("inv"), role: "admin" });

    assert.equal((await admin.patch(`${base}/${invited.id}`, { role: "owner" })).status, 400);
  });

  test("the owner can't be demoted or removed directly", async () => {
    const detail = await addBusiness();
    const path = `/admin/merchants/${detail.merchant.id}/users/${detail.users[0].id}`;

    assert.equal((await admin.patch(path, { role: "viewer" })).status, 400);
    assert.equal((await admin.delete(path)).status, 400);
  });

  test("removes a user", async () => {
    const detail = await addBusiness();
    const base = `/admin/merchants/${detail.merchant.id}/users`;
    const { body: dev } = await admin.post(base, { fullName: "Dev", email: email("dev") });

    assert.equal((await admin.delete(`${base}/${dev.id}`)).status, 200);

    const users = (await admin.get(`/admin/merchants/${detail.merchant.id}`)).body.users;
    assert.equal(users.length, 1);
  });

  test("a user can't be changed through another business's link", async () => {
    const detail = await addBusiness();
    const other = await addBusiness();
    const { body: dev } = await admin.post(`/admin/merchants/${detail.merchant.id}/users`, { fullName: "Dev", email: email("dev") });

    assert.equal((await admin.patch(`/admin/merchants/${other.merchant.id}/users/${dev.id}`, { fullName: "X Y" })).status, 404);
  });
});
