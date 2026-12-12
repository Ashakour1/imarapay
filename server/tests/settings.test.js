// Admin › Settings: system-wide settings only super admins can change, used by emails,
// checkout pages, new businesses and sign-ups.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, disconnect, gatewayCode, newBusiness, prisma, client, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

let server;
let admin;
let saved; // the settings rows from before the tests, put back after

before(async () => {
  saved = await prisma.setting.findMany();
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
});

after(async () => {
  await prisma.setting.deleteMany();
  for (const { key, value, updatedBy } of saved) await prisma.setting.create({ data: { key, value, updatedBy } });
  await cleanup();
  await server.stop();
  await disconnect();
});

describe("System settings", () => {
  test("only super admins can read or change them", async () => {
    const finance = await signedInStaff(server.base, "finance");
    assert.equal((await finance.get("/admin/settings")).status, 403);
    assert.equal((await finance.patch("/admin/settings/company", { supportEmail: "help@example.com" })).status, 403);

    const res = await admin.get("/admin/settings");
    assert.equal(res.status, 200);
    for (const section of ["company", "email", "payments", "signups", "system"]) assert.ok(res.body[section], section);
    assert.equal(res.body.system.encryption, "ok");
    assert.equal((await admin.patch("/admin/settings/constructor", {})).status, 404);
  });

  test("company details are saved, checked and logged", async () => {
    const res = await admin.patch("/admin/settings/company", { supportEmail: "Help@Example.com", supportPhone: "+254 700 000 000" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.supportEmail, "help@example.com");
    assert.equal(res.body.legalName, "Imara Financial Technologies", "fields not sent stay as they were");
    assert.equal((await admin.patch("/admin/settings/company", { supportEmail: "nope" })).status, 400);
    assert.equal((await admin.patch("/admin/settings/company", { website: "javascript:alert(1)" })).status, 400);

    const line = await prisma.auditLog.findFirst({ where: { action: "settings.updated", actorId: admin.staff.id }, orderBy: { createdAt: "desc" } });
    assert.deepEqual(line.details.changed.sort(), ["supportEmail", "supportPhone"]);
  });

  test("the email password is stored encrypted and never sent back; test emails use the settings", async () => {
    const noHost = await admin.patch("/admin/settings/email", { mode: "smtp", host: "" });
    assert.equal(noHost.status, 400, "a mail server needs an address");

    const res = await admin.patch("/admin/settings/email", { mode: "smtp", host: "127.0.0.1", port: 1, username: "mailer", password: "s3cret-pass", fromName: "ImaraPay", fromAddress: "no-reply@example.com" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.passwordSet, true);
    assert.ok(!JSON.stringify(res.body).includes("s3cret-pass"));
    assert.equal(res.body.passwordEnc, undefined);
    const row = await prisma.setting.findUnique({ where: { key: "email" } });
    assert.ok(!JSON.stringify(row.value).includes("s3cret-pass"), "the database holds it encrypted");

    // Nothing listens on port 1: the email is saved as failed, with the reason.
    const failed = await admin.post("/admin/settings/email/test", { to: "someone@example.com" });
    assert.equal(failed.status, 200);
    assert.equal(failed.body.status, "failed");
    assert.ok(failed.body.error);

    // An empty password keeps the saved one; log-only saves the email without sending it.
    const kept = await admin.patch("/admin/settings/email", { mode: "log_only", password: "" });
    assert.equal(kept.body.passwordSet, true);
    const logged = await admin.post("/admin/settings/email/test", { to: "someone@example.com" });
    assert.equal(logged.body.status, "logged");
    const email = await prisma.emailOutbox.findFirst({ where: { toEmail: "someone@example.com", template: "test" }, orderBy: { createdAt: "desc" } });
    assert.match(email.html, /Imara Financial Technologies/, "every email has the company footer");
  });

  test("new businesses get the default integration options; sign-ups can be paused", async () => {
    await admin.patch("/admin/settings/payments", { defaultIntegrations: ["hosted_checkout"] });
    const b = await signedUpBusiness(server.base);
    const row = await prisma.merchant.findUnique({ where: { id: b.merchant.id } });
    assert.deepEqual(row.integrations, ["hosted_checkout"]);
    assert.equal((await admin.patch("/admin/settings/payments", { defaultIntegrations: [] })).status, 400);
    await admin.patch("/admin/settings/payments", { defaultIntegrations: ["api", "hosted_checkout", "payment_links"] });

    await admin.patch("/admin/settings/signups", { open: false });
    const closed = await client(server.base).post("/panel/auth/register", newBusiness());
    assert.equal(closed.status, 403);
    assert.equal(closed.body.code, "signups_closed");
    await admin.patch("/admin/settings/signups", { open: true });
    assert.equal((await client(server.base).post("/panel/auth/register", newBusiness())).status, 201);
  });

  test("checkout pages stay open for the hours set", async () => {
    await admin.patch("/admin/settings/payments", { checkoutHours: 2 });
    const gw = gatewayCode();
    await admin.post("/admin/gateways", { code: gw, name: "Wallet", operator: "Test Telecom", country: "SO", type: "mobile_money", currencies: ["USD"] });
    await admin.patch(`/admin/gateways/${gw}`, { status: "active", testEnabled: true });

    const b = await signedUpBusiness(server.base);
    const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
    const res = await fetch(`${server.base}/v1/checkout/sessions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key.secret}`, "content-type": "application/json" },
      body: JSON.stringify({ amount: 5, currency: "USD" }),
    });
    const cs = await res.json();
    assert.equal(res.status, 201, JSON.stringify(cs));
    const hours = (new Date(cs.expiresAt) - Date.now()) / 3_600_000;
    assert.ok(hours > 1.9 && hours <= 2, `open for ${hours} hours`);
    await admin.patch("/admin/settings/payments", { checkoutHours: 24 });
  });
});
