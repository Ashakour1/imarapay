// Step 2: password reset, invites, emails, API keys and the audit log.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, cleanup, client, createStaff, disconnect, email, linkFromLatestEmail, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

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

describe("Forgot and reset password", () => {
  test("answers the same whether or not the email has an account", async () => {
    const known = await signedUpBusiness(server.base);
    const api = client(server.base);

    const a = await api.post("/panel/auth/forgot-password", { email: known.email });
    const b = await api.post("/panel/auth/forgot-password", { email: email("nobody") });

    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(a.body.message, b.body.message);
  });

  test("the emailed link resets the password once, and signs out other devices", async () => {
    const { api: oldSession, email: address } = await signedUpBusiness(server.base);
    await client(server.base).post("/panel/auth/forgot-password", { email: address });
    const { token, url } = await linkFromLatestEmail(address);
    assert.match(url, /\/reset-password\?token=/);

    const info = await client(server.base).get(`/panel/auth/token?token=${token}`);
    assert.equal(info.body.valid, true);
    assert.equal(info.body.email, address);

    const reset = await client(server.base).post("/panel/auth/reset-password", { token, password: "a-brand-new-password" });
    assert.equal(reset.status, 200);

    assert.equal((await oldSession.get("/panel/me")).status, 401, "old session ended");
    assert.equal((await client(server.base).post("/panel/auth/login", { email: address, password: "a-brand-new-password" })).status, 200);
    assert.equal((await client(server.base).post("/panel/auth/login", { email: address, password: PASSWORD })).status, 401);

    const again = await client(server.base).post("/panel/auth/reset-password", { token, password: "another-new-password" });
    assert.equal(again.status, 400, "a link works only once");
  });

  test("a short password is refused", async () => {
    const { email: address } = await signedUpBusiness(server.base);
    await client(server.base).post("/panel/auth/forgot-password", { email: address });
    const { token } = await linkFromLatestEmail(address);

    const res = await client(server.base).post("/panel/auth/reset-password", { token, password: "short" });
    assert.equal(res.status, 400);
  });

  test("a bad or expired link is not valid", async () => {
    const res = await client(server.base).get("/panel/auth/token?token=not-a-real-token-at-all-123");
    assert.equal(res.body.valid, false);

    const { email: address } = await signedUpBusiness(server.base);
    await client(server.base).post("/panel/auth/forgot-password", { email: address });
    const { token } = await linkFromLatestEmail(address);
    await prisma.authToken.updateMany({ where: { usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });

    assert.equal((await client(server.base).get(`/panel/auth/token?token=${token}`)).body.valid, false);
  });

  test("a merchant link doesn't work on the staff side", async () => {
    const { email: address } = await signedUpBusiness(server.base);
    await client(server.base).post("/panel/auth/forgot-password", { email: address });
    const { token } = await linkFromLatestEmail(address);

    assert.equal((await client(server.base).get(`/admin/auth/token?token=${token}`)).body.valid, false);
  });

  test("staff reset their password too, with 12+ characters", async () => {
    const staff = await createStaff({ role: "support" });
    await client(server.base).post("/admin/auth/forgot-password", { email: staff.email });
    const { token, url } = await linkFromLatestEmail(staff.email);
    assert.match(url, /\/admin\/reset-password\?token=/);

    assert.equal((await client(server.base).post("/admin/auth/reset-password", { token, password: "eleven-char" })).status, 400);
    assert.equal((await client(server.base).post("/admin/auth/reset-password", { token, password: "twelve-chars-ok" })).status, 200);
    assert.equal((await client(server.base).post("/admin/auth/login", { email: staff.email, password: "twelve-chars-ok" })).status, 200);
  });

  test("too many reset requests are slowed down", async () => {
    const address = email("flood");
    const api = client(server.base);
    for (let i = 0; i < 5; i++) await api.post("/panel/auth/forgot-password", { email: address });

    assert.equal((await api.post("/panel/auth/forgot-password", { email: address })).status, 429);
  });
});

describe("Invites", () => {
  test("adding a user without a password emails an invite they can accept", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const address = email("invited");

    const added = await admin.post(`/admin/merchants/${merchant.id}/users`, { fullName: "New Person", email: address, role: "developer" });
    assert.equal(added.status, 201);
    assert.equal(added.body.invitePending, true);

    const { token, url, mail } = await linkFromLatestEmail(address);
    assert.equal(mail.template, "invite");
    assert.match(url, /\/accept-invite\?token=/);

    const info = await client(server.base).get(`/panel/auth/token?token=${token}`);
    assert.equal(info.body.purpose, "invite");
    assert.equal(info.body.fullName, "New Person");

    assert.equal((await client(server.base).post("/panel/auth/reset-password", { token, password: "my-own-password" })).status, 200);
    const login = await client(server.base).post("/panel/auth/login", { email: address, password: "my-own-password" });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, "developer");
  });

  test("staff can resend an invite or send a reset link", async () => {
    const { merchant, owner } = await signedUpBusiness(server.base);
    const { body: invited } = await admin.post(`/admin/merchants/${merchant.id}/users`, { fullName: "Invitee", email: email("inv"), role: "viewer" });

    assert.equal((await admin.post(`/admin/users/${invited.id}/send-access`)).status, 200);
    assert.equal((await linkFromLatestEmail(invited.email)).mail.template, "invite");

    assert.equal((await admin.post(`/admin/users/${owner.id}/send-access`)).status, 200);
    assert.equal((await linkFromLatestEmail(owner.email)).mail.template, "password_reset");
  });
});

describe("Emails page (/admin/emails)", () => {
  test("lists sent emails and shows one in full", async () => {
    const { email: address } = await signedUpBusiness(server.base);
    await client(server.base).post("/panel/auth/forgot-password", { email: address });

    const list = await admin.get(`/admin/emails?q=${encodeURIComponent(address)}`);
    assert.equal(list.status, 200);
    assert.ok(["smtp", "log_only"].includes(list.body.delivery));
    assert.equal(list.body.data[0].toEmail, address);
    assert.equal(list.body.data[0].html, undefined, "the list doesn't carry the content");

    const one = await admin.get(`/admin/emails/${list.body.data[0].id}`);
    assert.match(one.body.html, /Reset your password/);
  });

  test("finance can't read emails", async () => {
    const finance = await signedInStaff(server.base, "finance");
    assert.equal((await finance.get("/admin/emails")).status, 403);
  });
});

describe("API keys (/panel/api-keys)", () => {
  test("creates a test key, shows the secret once, stores only a hash", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);

    const res = await api.post("/panel/api-keys", { name: "Backend", mode: "test" });
    assert.equal(res.status, 201);
    assert.match(res.body.secret, /^sk_test_/);
    assert.equal(res.body.prefix, res.body.secret.slice(0, 12));

    const row = await prisma.apiKey.findUnique({ where: { id: res.body.id } });
    assert.notEqual(row.keyHash, res.body.secret);

    const list = await api.get("/panel/api-keys");
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.data[0].secret, undefined, "the secret is never shown again");
    assert.equal((await api.get("/panel/me")).body.counts.activeKeys, 1);
    assert.equal(merchant.status, "pending");
  });

  test("live keys need a verified, active business", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    assert.equal((await api.post("/panel/api-keys", { name: "Live", mode: "live" })).status, 403);

    await prisma.merchant.update({ where: { id: merchant.id }, data: { kybStatus: "approved", status: "active" } });
    const res = await api.post("/panel/api-keys", { name: "Live", mode: "live" });
    assert.equal(res.status, 201);
    assert.match(res.body.secret, /^sk_live_/);
  });

  test("revoking stops the key; viewers can't see keys", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    const { body: key } = await api.post("/panel/api-keys", { mode: "test" });

    assert.equal((await api.post(`/panel/api-keys/${key.id}/revoke`)).status, 200);
    assert.ok((await api.get("/panel/api-keys")).body.data[0].revokedAt);

    const { default: bcrypt } = await import("bcryptjs");
    const viewerEmail = email("viewer");
    await prisma.merchantUser.create({ data: { merchantId: merchant.id, fullName: "Viewer", email: viewerEmail, role: "viewer", passwordHash: await bcrypt.hash(PASSWORD, 4) } });
    const viewer = client(server.base);
    await viewer.post("/panel/auth/login", { email: viewerEmail, password: PASSWORD });
    assert.equal((await viewer.get("/panel/api-keys")).status, 403);
  });

  test("suspending a business revokes its live keys, and staff can revoke any key", async () => {
    const { api, merchant } = await signedUpBusiness(server.base);
    await prisma.merchant.update({ where: { id: merchant.id }, data: { kybStatus: "approved", status: "active" } });
    const { body: live } = await api.post("/panel/api-keys", { mode: "live" });
    const { body: test } = await api.post("/panel/api-keys", { mode: "test" });

    await admin.post(`/admin/merchants/${merchant.id}/status`, { status: "suspended", reason: "Checking activity" });
    const keys = (await admin.get(`/admin/merchants/${merchant.id}`)).body.apiKeys;
    assert.ok(keys.find((k) => k.id === live.id).revokedAt, "live key revoked");
    assert.equal(keys.find((k) => k.id === test.id).revokedAt, null, "test key kept");

    assert.equal((await admin.post(`/admin/merchants/${merchant.id}/api-keys/${test.id}/revoke`)).status, 200);
  });

  test("compliance can create a key for a business; the key works on /v1", async () => {
    const { merchant } = await signedUpBusiness(server.base);

    const { status, body } = await admin.post(`/admin/merchants/${merchant.id}/api-keys`, { name: "Made by support", mode: "test" });
    assert.equal(status, 201, JSON.stringify(body));
    assert.match(body.secret, /^sk_test_/);
    const works = await fetch(`${server.base}/v1/transactions`, { headers: { authorization: `Bearer ${body.secret}` } });
    assert.equal(works.status, 200);

    assert.equal((await admin.post(`/admin/merchants/${merchant.id}/api-keys`, { mode: "live" })).status, 403, "live needs a verified business");

    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.post(`/admin/merchants/${merchant.id}/api-keys`, { mode: "test" })).status, 403, "only compliance and super admins");
  });
});

describe("Audit log", () => {
  test("records who did what, newest first, and pages back", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    await admin.patch(`/admin/merchants/${merchant.id}`, { tradingName: "Audited Shop" });

    const activity = await admin.get(`/admin/merchants/${merchant.id}/audit`);
    assert.equal(activity.status, 200);
    const [latest, first] = [activity.body.data[0], activity.body.data.at(-1)];
    assert.equal(latest.action, "merchant.updated");
    assert.equal(latest.actorType, "user");
    assert.equal(latest.actorName, "Test Staff");
    assert.equal(first.action, "merchant.registered");
    assert.equal(first.actorType, "merchant_user");

    const page1 = await admin.get("/admin/audit?limit=2");
    assert.equal(page1.body.data.length, 2);
    const page2 = await admin.get(`/admin/audit?limit=2&before=${page1.body.data[1].id}`);
    assert.ok(page2.body.data.every((r) => r.id < page1.body.data[1].id));
  });

  test("staff sign-ins are recorded", async () => {
    const someone = await signedInStaff(server.base, "finance");
    const rows = (await admin.get("/admin/audit?limit=20")).body.data;
    assert.ok(rows.some((r) => r.action === "staff.signed_in" && r.actorName === someone.staff.fullName));
  });
});
