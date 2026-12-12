// Step 3: verification documents (KYB) and payout accounts.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { PASSWORD, cleanup, client, disconnect, email, files, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

let server;
let admin;

before(async () => {
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

// Uploads a file as one document type.
const upload = (api, type, file = files.pdf(), name = `${type}.pdf`) => {
  const form = new FormData();
  form.set("type", type);
  form.set("file", file, name);
  return api.post("/panel/kyb/documents", form);
};

// A company needs these three.
const REQUIRED = ["registration_cert", "director_id", "proof_of_address"];

const signedInAs = async (merchantId, role) => {
  const address = email(role);
  await prisma.merchantUser.create({ data: { merchantId, fullName: `Test ${role}`, email: address, role, passwordHash: await bcrypt.hash(PASSWORD, 4) } });
  const api = client(server.base);
  await api.post("/panel/auth/login", { email: address, password: PASSWORD });
  return api;
};

describe("Verification documents", () => {
  test("lists what's required for the business type", async () => {
    const company = await signedUpBusiness(server.base);
    const soleTrader = await signedUpBusiness(server.base, { businessType: "sole_trader" });

    assert.deepEqual((await company.api.get("/panel/kyb")).body.required, REQUIRED);
    assert.deepEqual((await soleTrader.api.get("/panel/kyb")).body.required, ["director_id", "proof_of_address"]);
  });

  test("uploads a PDF and a PNG", async () => {
    const { api } = await signedUpBusiness(server.base);

    const pdf = await upload(api, "registration_cert");
    assert.equal(pdf.status, 201, JSON.stringify(pdf.body));
    assert.equal(pdf.body.mimeType, "application/pdf");
    assert.equal(pdf.body.status, "pending");
    assert.equal(pdf.body.sha256.length, 64);

    const png = await upload(api, "director_id", files.png(), "id.png");
    assert.equal(png.status, 201);
    assert.equal(png.body.mimeType, "image/png");

    assert.equal((await api.get("/panel/kyb")).body.documents.length, 2);
  });

  test("a file pretending to be a PDF is refused", async () => {
    const { api } = await signedUpBusiness(server.base);
    const res = await upload(api, "director_id", files.fakePdf(), "id.pdf");
    assert.equal(res.status, 400);
    assert.match(res.body.message, /PDF, JPG or PNG/);
  });

  test("files over 10 MB are refused", async () => {
    const { api } = await signedUpBusiness(server.base);
    const big = new Blob([Buffer.concat([Buffer.from("%PDF"), Buffer.alloc(10 * 1024 * 1024 + 1)])]);
    const res = await upload(api, "director_id", big, "big.pdf");
    assert.equal(res.status, 400);
    assert.match(res.body.message, /10 MB/);
  });

  test("developers can't upload", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const dev = await signedInAs(merchant.id, "developer");
    assert.equal((await upload(dev, "director_id")).status, 403);
  });

  test("submitting needs every required document", async () => {
    const { api } = await signedUpBusiness(server.base);
    await upload(api, "registration_cert");

    assert.equal((await api.post("/panel/kyb/submit")).status, 400);
  });

  test("the full review: submit, staff view and approve each file, approve the business", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    for (const type of REQUIRED) await upload(api, type);

    assert.equal((await api.post("/panel/kyb/submit")).status, 200);
    assert.equal((await api.get("/panel/kyb")).body.kybStatus, "submitted");
    assert.equal((await upload(api, "tax_cert")).status, 400, "locked while in review");

    const detail = (await admin.get(`/admin/merchants/${merchant.id}`)).body;
    assert.deepEqual(detail.requiredDocuments, REQUIRED);
    assert.equal(detail.documents.length, 3);

    const file = await admin.get(`/admin/documents/${detail.documents[0].id}/file`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("content-type"), "application/pdf");
    assert.equal(file.body.subarray(0, 4).toString(), "%PDF");

    for (const doc of detail.documents) {
      const r = await admin.post(`/admin/documents/${doc.id}/review`, { status: "approved" });
      assert.equal(r.status, 200);
      assert.equal(r.body.reviewedByName, "Test Staff");
    }

    const decision = await admin.post(`/admin/merchants/${merchant.id}/decision`, { decision: "approve" });
    assert.equal(decision.status, 200);
    assert.equal(decision.body.status, "active");

    const audit = (await admin.get(`/admin/merchants/${merchant.id}/audit`)).body.data.map((a) => a.action);
    for (const action of ["kyb.submitted", "kyb_document.viewed", "kyb_document.approved", "merchant.approved"]) {
      assert.ok(audit.includes(action), `audit has ${action}`);
    }
  });

  test("rejecting a document needs a note, which the business sees", async () => {
    const { api } = await signedUpBusiness(server.base);
    const { body: doc } = await upload(api, "director_id");

    assert.equal((await admin.post(`/admin/documents/${doc.id}/review`, { status: "rejected" })).status, 400);
    assert.equal((await admin.post(`/admin/documents/${doc.id}/review`, { status: "rejected", note: "Photo is blurry" })).status, 200);

    const mine = (await api.get("/panel/kyb")).body.documents[0];
    assert.equal(mine.status, "rejected");
    assert.equal(mine.reviewNote, "Photo is blurry");
  });

  test("support can't view or review documents", async () => {
    const support = await signedInStaff(server.base, "support");
    const { api } = await signedUpBusiness(server.base);
    const { body: doc } = await upload(api, "director_id");

    assert.equal((await support.get(`/admin/documents/${doc.id}/file`)).status, 403);
    assert.equal((await support.post(`/admin/documents/${doc.id}/review`, { status: "approved" })).status, 403);
  });

  test("removes an upload, but never an approved one", async () => {
    const { api } = await signedUpBusiness(server.base);
    const { body: a } = await upload(api, "director_id");
    const { body: b } = await upload(api, "proof_of_address");
    await admin.post(`/admin/documents/${b.id}/review`, { status: "approved" });

    assert.equal((await api.delete(`/panel/kyb/documents/${a.id}`)).status, 200);
    assert.equal((await api.delete(`/panel/kyb/documents/${b.id}`)).status, 400);
  });
});

describe("Payout accounts", () => {
  const wallet = { type: "mobile_wallet", currency: "USD", accountName: "Test Shop Ltd", accountNumber: "+252 61 555 1234", walletProvider: "evc_plus" };
  const bank = { type: "bank", currency: "USD", accountName: "Test Shop Ltd", accountNumber: "0012-3456-7890", bankName: "Premier Bank" };

  test("adds a wallet; the first account in a currency becomes the default", async () => {
    const { api } = await signedUpBusiness(server.base);

    const res = await api.post("/panel/payout-accounts", wallet);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.accountLast4, "1234");
    assert.equal(res.body.isDefault, true);
    assert.equal(res.body.accountNumber, undefined, "the full number is never sent back");
  });

  test("a bank account needs a bank name; a wallet needs a provider", async () => {
    const { api } = await signedUpBusiness(server.base);
    assert.equal((await api.post("/panel/payout-accounts", { ...bank, bankName: undefined })).status, 400);
    assert.equal((await api.post("/panel/payout-accounts", { ...wallet, walletProvider: undefined })).status, 400);
  });

  test("one default per currency; deleting the default promotes another", async () => {
    const { api } = await signedUpBusiness(server.base);
    const { body: first } = await api.post("/panel/payout-accounts", wallet);
    const { body: second } = await api.post("/panel/payout-accounts", bank);
    assert.equal(second.isDefault, false);

    await api.post(`/panel/payout-accounts/${second.id}/default`);
    let list = (await api.get("/panel/payout-accounts")).body.data;
    assert.equal(list.filter((a) => a.isDefault).length, 1);
    assert.equal(list.find((a) => a.isDefault).id, second.id);

    await api.delete(`/panel/payout-accounts/${second.id}`);
    list = (await api.get("/panel/payout-accounts")).body.data;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, first.id);
    assert.equal(list[0].isDefault, true);
  });

  test("viewers can see but not add accounts", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const viewer = await signedInAs(merchant.id, "viewer");
    assert.equal((await viewer.get("/panel/payout-accounts")).status, 200);
    assert.equal((await viewer.post("/panel/payout-accounts", wallet)).status, 403);
  });

  test("finance verifies accounts; compliance can't", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    const { body: account } = await api.post("/panel/payout-accounts", wallet);
    const finance = await signedInStaff(server.base, "finance");
    const compliance = await signedInStaff(server.base, "compliance");

    assert.equal((await compliance.post(`/admin/payout-accounts/${account.id}/verify`, { verified: true })).status, 403);
    assert.equal((await finance.post(`/admin/payout-accounts/${account.id}/verify`, { verified: true })).status, 200);

    const shown = (await admin.get(`/admin/merchants/${merchant.id}`)).body.payoutAccounts[0];
    assert.ok(shown.verifiedAt);
    assert.equal(shown.verifiedByName, "Test Staff");

    assert.equal((await finance.post(`/admin/payout-accounts/${account.id}/verify`, { verified: false })).status, 200);
    assert.equal((await admin.get(`/admin/merchants/${merchant.id}`)).body.payoutAccounts[0].verifiedAt, null);
  });

  test("compliance can add a payout account while creating the business", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const res = await admin.post(`/admin/merchants/${merchant.id}/payout-accounts`, bank);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.isDefault, true);
    assert.equal(res.body.accountLast4, "7890");
    assert.equal((await admin.post(`/admin/merchants/${merchant.id}/payout-accounts`, { ...bank, bankName: undefined })).status, 400);
  });

  test("compliance can delete a merchant's payout account", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    const { body: account } = await api.post("/panel/payout-accounts", wallet);

    assert.equal((await admin.delete(`/admin/merchants/${merchant.id}/payout-accounts/${account.id}`)).status, 200);
    assert.equal((await api.get("/panel/payout-accounts")).body.data.length, 0);
  });
});
