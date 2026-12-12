// Admin console: staff accounts (/admin/staff) and merchant users (/admin/users).
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, cleanup, client, createStaff, disconnect, email, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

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

describe("Staff accounts (/admin/staff)", () => {
  test("only super admins can manage staff", async () => {
    const compliance = await signedInStaff(server.base, "compliance");
    assert.equal((await compliance.get("/admin/staff")).status, 403);
  });

  test("bad input is refused with a message per field", async () => {
    const res = await admin.post("/admin/staff", { fullName: "A", email: "nope", temporaryPassword: "short", role: "boss" });

    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ["email", "fullName", "role", "temporaryPassword"]);
  });

  test("adds a staff member who can then sign in", async () => {
    const address = email("staff");

    const res = await admin.post("/admin/staff", {
      fullName: "  Amina Test  ",
      email: address.toUpperCase(),
      role: "finance",
      temporaryPassword: "a-long-temp-password",
      isAdmin: true, // not a real field: ignored
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.fullName, "Amina Test");
    assert.equal(res.body.email, address);
    assert.equal(res.body.passwordHash, undefined);
    assert.equal(res.body.isAdmin, undefined);

    const login = await client(server.base).post("/admin/auth/login", { email: address, password: "a-long-temp-password" });
    assert.equal(login.status, 200);
    assert.equal(login.body.role, "finance");
  });

  test("the same email can't be used twice", async () => {
    const address = email("staff");
    await admin.post("/admin/staff", { fullName: "First", email: address, temporaryPassword: "a-long-temp-password" });

    const again = await admin.post("/admin/staff", { fullName: "Second", email: address, temporaryPassword: "a-long-temp-password" });

    assert.equal(again.status, 400);
  });

  test("lists staff without deleted accounts", async () => {
    const gone = await createStaff({ status: "deleted" });
    const res = await admin.get("/admin/staff");

    assert.equal(res.status, 200);
    assert.ok(res.body.data.some((s) => s.id === admin.staff.id));
    assert.ok(!res.body.data.some((s) => s.id === gone.id));
  });

  test("edits name and role, but nobody changes their own role", async () => {
    const other = await createStaff({ role: "support" });

    const res = await admin.patch(`/admin/staff/${other.id}`, { fullName: "Renamed", role: "compliance" });
    assert.equal(res.status, 200);
    assert.equal(res.body.role, "compliance");

    const self = await admin.patch(`/admin/staff/${admin.staff.id}`, { role: "support" });
    assert.equal(self.status, 400);
  });

  test("disable signs them out and blocks sign-in; enable lets them back", async () => {
    const other = await createStaff({ role: "support" });
    const theirSession = client(server.base);
    await theirSession.post("/admin/auth/login", { email: other.email, password: PASSWORD });

    assert.equal((await admin.post(`/admin/staff/${other.id}/disable`)).status, 200);
    assert.equal((await theirSession.get("/admin/me")).status, 401);
    assert.equal((await client(server.base).post("/admin/auth/login", { email: other.email, password: PASSWORD })).status, 403);

    assert.equal((await admin.post(`/admin/staff/${other.id}/enable`)).status, 200);
    assert.equal((await client(server.base).post("/admin/auth/login", { email: other.email, password: PASSWORD })).status, 200);
  });

  test("nobody can disable or delete themselves", async () => {
    assert.equal((await admin.post(`/admin/staff/${admin.staff.id}/disable`)).status, 400);
    assert.equal((await admin.delete(`/admin/staff/${admin.staff.id}`)).status, 400);
  });

  test("deleting hides the account and blocks sign-in", async () => {
    const other = await createStaff({ role: "support" });

    assert.equal((await admin.delete(`/admin/staff/${other.id}`)).status, 200);

    assert.equal((await admin.get(`/admin/staff/${other.id}`)).status, 404);
    assert.equal((await client(server.base).post("/admin/auth/login", { email: other.email, password: PASSWORD })).status, 401);
  });
});

describe("Merchant users (/admin/users)", () => {
  test("lists people across businesses with totals", async () => {
    const { owner } = await signedUpBusiness(server.base);

    const res = await admin.get(`/admin/users?q=${encodeURIComponent(owner.email)}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].merchantName, "Test Shop Ltd");
    assert.equal(res.body.data[0].passwordHash, undefined);
    assert.ok(res.body.totals.total >= 1);
  });

  test("filters invited people", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const { body: invited } = await admin.post(`/admin/merchants/${merchant.id}/users`, { fullName: "Invited One", email: email("inv"), role: "viewer" });

    const res = await admin.get("/admin/users?status=invited");

    assert.ok(res.body.data.some((u) => u.id === invited.id));
    assert.ok(res.body.data.every((u) => u.invitePending));
  });

  test("owners can't be disabled here", async () => {
    const { owner } = await signedUpBusiness(server.base);
    assert.equal((await admin.post(`/admin/users/${owner.id}/disable`)).status, 400);
  });

  test("disable, enable and sign out a user", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const { body: dev } = await admin.post(`/admin/merchants/${merchant.id}/users`, { fullName: "Dev Person", email: email("dev"), role: "developer" });
    await prisma.merchantUser.update({ where: { id: dev.id }, data: { passwordHash: "set" } });

    assert.equal((await admin.post(`/admin/users/${dev.id}/disable`)).status, 200);
    assert.equal((await prisma.merchantUser.findUnique({ where: { id: dev.id } })).status, "suspended");

    assert.equal((await admin.post(`/admin/users/${dev.id}/enable`)).status, 200);
    assert.equal((await prisma.merchantUser.findUnique({ where: { id: dev.id } })).status, "active");

    const before = (await prisma.merchantUser.findUnique({ where: { id: dev.id } })).sessionVersion;
    assert.equal((await admin.post(`/admin/users/${dev.id}/sign-out`)).status, 200);
    assert.equal((await prisma.merchantUser.findUnique({ where: { id: dev.id } })).sessionVersion, before + 1);
  });

  test("support can sign people out but not disable them", async () => {
    const support = await signedInStaff(server.base, "support");
    const { merchant } = await signedUpBusiness(server.base);
    const { body: dev } = await admin.post(`/admin/merchants/${merchant.id}/users`, { fullName: "Dev Person", email: email("dev"), role: "developer" });

    assert.equal((await support.post(`/admin/users/${dev.id}/disable`)).status, 403);
    assert.equal((await support.post(`/admin/users/${dev.id}/sign-out`)).status, 200);
  });
});

test("unknown paths answer in JSON", async () => {
  const res = await client(server.base).get("/does-not-exist");
  assert.equal(res.status, 404);
  assert.match(res.body.message, /Not found/);
});
