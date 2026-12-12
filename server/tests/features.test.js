// Webhooks, team, profile, email confirmation, payment links, refunds and balance changes with approvals,
// blocklist, search, alerts, gateway health, notices and the emails they send.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { sign } from "../services/webhooks.service.js";
import { PASSWORD, cleanup, client, disconnect, email, gatewayCode, linkFromLatestEmail, newBusiness, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

let server;
let admin;
let finance;
let gw;
let saved; // settings rows from before, put back after
let hook; // a local server that records the webhooks it gets

before(async () => {
  saved = await prisma.setting.findMany();
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
  finance = await signedInStaff(server.base, "finance");
  gw = gatewayCode();
  await admin.post("/admin/gateways", { code: gw, name: "Test Wallet", operator: "Test Telecom", country: "SO", type: "mobile_money", currencies: ["USD"], commissionBps: 100, feeBps: 250 });
  await admin.patch(`/admin/gateways/${gw}`, { status: "active", testEnabled: true });

  const received = [];
  let answer = 200;
  const s = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({ headers: req.headers, body });
      res.writeHead(answer).end("ok");
    });
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  hook = { url: `http://127.0.0.1:${s.address().port}/hook`, received, answerWith: (code) => (answer = code), stop: () => new Promise((r) => s.close(r)) };
});

after(async () => {
  await prisma.setting.deleteMany();
  for (const { key, value, updatedBy } of saved) await prisma.setting.create({ data: { key, value, updatedBy } });
  await cleanup();
  await hook.stop();
  await server.stop();
  await disconnect();
});

const business = async (opts) => {
  const b = await signedUpBusiness(server.base, opts);
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
  const v1 = async (method, path, body) => {
    const res = await fetch(`${server.base}${path}`, { method, headers: { authorization: `Bearer ${key.secret}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  return { ...b, v1 };
};

// A paid $25 test payment.
const paidPayment = async (b, body = {}) => {
  const { body: t } = await b.v1("POST", "/v1/payments", { amount: 25, currency: "USD", method: gw, phone: "+252 61 555 1234", ...body });
  await prisma.transaction.update({ where: { id: t.id }, data: { createdAt: new Date(Date.now() - 10000) } });
  const done = (await b.v1("GET", `/v1/transactions/${t.id}`)).body;
  assert.equal(done.status, "succeeded");
  return done;
};

const waitFor = async (check, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (await check()) return true;
  return false;
};

describe("Webhooks", () => {
  test("an endpoint gets a signed event when a payment succeeds", async () => {
    const b = await business();
    const created = await b.api.post("/panel/webhooks", { url: hook.url, mode: "test", events: ["transaction.succeeded"] });
    assert.equal(created.status, 201);
    assert.match(created.body.secret, /^whsec_/);

    const t = await paidPayment(b);
    assert.ok(await waitFor(() => hook.received.some((r) => r.body.includes(t.id))), "the webhook arrived");
    const got = hook.received.find((r) => r.body.includes(t.id));
    const event = JSON.parse(got.body);
    assert.equal(event.type, "transaction.succeeded");
    assert.equal(event.data.object.id, t.id);
    assert.equal(event.data.object.amount, 25, "in dollars, like the API");

    const { t: ts, v1 } = Object.fromEntries(got.headers["imara-signature"].split(",").map((p) => p.split("=")));
    assert.equal(v1, sign(created.body.secret, ts, got.body), "the signature checks out with the secret");

    const detail = await b.api.get(`/panel/webhooks/${created.body.id}`);
    assert.ok(await waitFor(async () => (await b.api.get(`/panel/webhooks/${created.body.id}`)).body.deliveries.some((d) => d.status === "succeeded")));
    assert.equal(detail.status, 200);
  });

  test("a failed delivery is retried later, and can be sent again now", async () => {
    const b = await business();
    const { body: ep } = await b.api.post("/panel/webhooks", { url: hook.url, mode: "test", events: ["*"] });
    hook.answerWith(500);
    const test1 = await b.api.post(`/panel/webhooks/${ep.id}/test`, {});
    assert.equal(test1.body.status, "pending");
    assert.equal(test1.body.last_status_code, 500);
    assert.ok(new Date(test1.body.next_attempt_at) > new Date(), "a retry is planned");

    hook.answerWith(200);
    const again = await b.api.post(`/panel/webhook-deliveries/${test1.body.id}/retry`, {});
    assert.equal(again.body.status, "succeeded");
    assert.equal(again.body.attempts, 2);
  });

  test("live endpoints must be public https, viewers can't manage webhooks, secrets can be rolled", async () => {
    const b = await business();
    assert.equal((await b.api.post("/panel/webhooks", { url: "http://shop.example.com/hook", mode: "live", events: ["*"] })).status, 400);
    assert.equal((await b.api.post("/panel/webhooks", { url: "https://localhost/hook", mode: "live", events: ["*"] })).status, 400);
    const { body: ep } = await b.api.post("/panel/webhooks", { url: "https://shop.example.com/hook", mode: "live", events: ["*"] });
    const first = (await b.api.get(`/panel/webhooks/${ep.id}/secret`)).body.secret;
    const rolled = (await b.api.post(`/panel/webhooks/${ep.id}/roll-secret`, {})).body.secret;
    assert.notEqual(first, rolled);
    assert.equal((await b.api.get(`/panel/webhooks/${ep.id}/secret`)).body.secret, rolled);

    await prisma.merchantUser.update({ where: { id: b.owner.id }, data: { role: "viewer" } });
    assert.equal((await b.api.get("/panel/webhooks")).status, 403);
  });
});

describe("Team and profile", () => {
  test("the owner invites people, changes roles and removes them; viewers can't", async () => {
    const b = await business();
    const invitedEmail = email("teammate");
    const invited = await b.api.post("/panel/team", { fullName: "Ayaan Dev", email: invitedEmail, role: "developer" });
    assert.equal(invited.status, 201);
    assert.equal(invited.body.invitePending, true);
    assert.equal((await linkFromLatestEmail(invitedEmail)).mail.template, "invite");

    assert.equal((await b.api.patch(`/panel/team/${invited.body.id}`, { role: "viewer" })).body.role, "viewer");
    assert.equal((await b.api.patch(`/panel/team/${b.owner.id}`, { role: "viewer" })).status, 400, "not yourself");
    assert.equal((await b.api.post(`/panel/team/${invited.body.id}/resend`, {})).status, 200);
    assert.equal((await b.api.delete(`/panel/team/${invited.body.id}`)).status, 200);
    assert.equal((await b.api.get("/panel/team")).body.data.length, 1);

    // A viewer joins and tries to invite someone.
    const viewerEmail = email("viewer");
    await b.api.post("/panel/team", { fullName: "Viewer Person", email: viewerEmail, role: "viewer" });
    const viewer = client(server.base);
    await viewer.post("/panel/auth/reset-password", { token: (await linkFromLatestEmail(viewerEmail)).token, password: PASSWORD });
    await viewer.post("/panel/auth/login", { email: viewerEmail, password: PASSWORD });
    assert.equal((await viewer.post("/panel/team", { fullName: "Someone Else", email: email("x"), role: "admin" })).status, 403);
    assert.equal((await viewer.get("/panel/me")).body.user.emailVerified, true, "accepting an invite confirms the email");
  });

  test("changing your password keeps you signed in here, signs out other devices and emails you", async () => {
    const b = await business();
    const other = client(server.base);
    await other.post("/panel/auth/login", { email: b.email, password: PASSWORD });

    assert.equal((await b.api.post("/panel/profile/password", { currentPassword: "wrong-password", newPassword: "a-new-password-2" })).status, 400);
    assert.equal((await b.api.post("/panel/profile/password", { currentPassword: PASSWORD, newPassword: "a-new-password-2" })).status, 200);
    assert.equal((await b.api.get("/panel/me")).status, 200);
    assert.equal((await other.get("/panel/me")).status, 401);
    assert.equal((await linkFromLatestEmail(b.email)).mail.template, "password_changed");
  });

  test("an unconfirmed email can't submit verification; the link confirms it; a confirm link can't set a password", async () => {
    const b = await business({ verified: false });
    assert.equal((await b.api.get("/panel/me")).body.user.emailVerified, false);
    assert.equal((await b.api.post("/panel/kyb/submit", {})).status, 403);

    const { token, mail } = await linkFromLatestEmail(b.email);
    assert.equal(mail.template, "verify_email");
    assert.equal((await client(server.base).post("/panel/auth/reset-password", { token, password: "hijack-password-1" })).status, 400);
    assert.equal((await client(server.base).post("/panel/auth/verify-email", { token })).status, 200);
    assert.equal((await b.api.get("/panel/me")).body.user.emailVerified, true);
    assert.equal((await client(server.base).post("/panel/auth/verify-email", { token })).status, 400, "a link works once");
  });

  test("a new email must be confirmed again", async () => {
    const b = await business();
    const newEmail = email("moved");
    const res = await b.api.post("/panel/profile/email", { currentPassword: PASSWORD, email: newEmail });
    assert.equal(res.status, 200);
    assert.equal(res.body.emailVerified, false);
    assert.equal((await linkFromLatestEmail(newEmail)).mail.template, "verify_email");
  });
});

describe("Payment links", () => {
  test("create, list and deactivate a link", async () => {
    const b = await business();
    const made = await b.api.post("/panel/payment-links", { mode: "test", amount: 1500, currency: "USD", description: "Blue dress", expiresInDays: 3 });
    assert.equal(made.status, 201);
    assert.match(made.body.url, /\/c\/cs_/);
    assert.ok(new Date(made.body.expiresAt) > new Date(Date.now() + 2.9 * 86_400_000));

    const page = await client(server.base).get(`/checkout/${made.body.id}`);
    assert.equal(page.body.amount, 1500);

    const list = await b.api.get("/panel/payment-links?mode=test");
    assert.equal(list.body.data.length, 1);
    assert.ok(list.body.currencies.includes("USD"));

    assert.equal((await b.api.post(`/panel/payment-links/${made.body.id}/deactivate`, {})).status, 200);
    assert.equal((await client(server.base).get(`/checkout/${made.body.id}`)).body.status, "expired");
  });

  test("payment links are an integration option, and a payment through a link records it", async () => {
    const b = await business();
    const link = { mode: "test", amount: 1500, currency: "USD", description: "Blue dress", expiresInDays: 3 };
    const made = await b.api.post("/panel/payment-links", link);
    assert.equal(made.status, 201);

    const paid = await client(server.base).post(`/checkout/${made.body.id}/pay`, { method: gw, name: "Ayaan Warsame", phone: "+252 61 555 1234" });
    assert.equal(paid.status, 201, JSON.stringify(paid.body));
    const txn = await prisma.transaction.findFirst({ where: { checkoutSessionId: made.body.id } });
    assert.equal(txn.integration, "payment_links");
    const filtered = await b.api.get("/panel/transactions?integration=payment_links");
    assert.deepEqual(filtered.body.data.map((t) => t.id), [txn.id], "filter by payment links");

    await admin.patch(`/admin/merchants/${b.merchant.id}`, { integrations: ["api", "hosted_checkout"] });
    const refused = await b.api.post("/panel/payment-links", link);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, "integration_not_enabled");
    assert.equal((await b.api.get("/panel/payment-links?mode=test")).body.data.length, 1, "links already made are still listed");
    assert.equal((await b.v1("POST", "/v1/checkout/sessions", { amount: 10, currency: "USD" })).status, 201, "hosted checkout through the API is separate");
  });
});

describe("Refunds, balance changes and approvals", () => {
  test("a small refund happens at once: payment, balance, webhook and the customer's email", async () => {
    const b = await business();
    await b.api.post("/panel/webhooks", { url: hook.url, mode: "test", events: ["refund.succeeded"] });
    const customerEmail = email("customer");
    const t = await paidPayment(b, { customer: { email: customerEmail } });
    assert.equal((await linkFromLatestEmail(customerEmail)).mail.template, "receipt");

    const before = (await b.api.get("/panel/balance?mode=test")).body;
    const res = await finance.post(`/admin/transactions/${t.id}/refunds`, { amount: 1000, reason: "Customer returned the item" });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, "succeeded");

    const detail = (await admin.get(`/admin/transactions/${t.id}`)).body;
    assert.equal(detail.status, "partially_refunded");
    assert.equal(detail.amountRefunded, 1000);
    assert.equal(detail.refunds.length, 1);
    const after_ = (await b.api.get("/panel/balance?mode=test")).body;
    assert.notDeepEqual(after_, before);
    assert.ok(await waitFor(() => hook.received.some((r) => r.body.includes('"refund.succeeded"') && r.body.includes(t.id))));
    assert.equal((await linkFromLatestEmail(customerEmail)).mail.template, "refund_receipt");

    assert.equal((await finance.post(`/admin/transactions/${t.id}/refunds`, { amount: 2000, reason: "Too much" })).status, 400, "can't refund more than is left");
  });

  test("above the limit a second person must approve; the requester can't", async () => {
    await admin.patch("/admin/settings/payments", { approvalAbove: { USD: 500 } }); // $5
    const b = await business();
    const t = await paidPayment(b);

    const asked = await finance.post(`/admin/transactions/${t.id}/refunds`, { reason: "Duplicate order" });
    assert.equal(asked.body.status, "pending_approval");
    assert.equal(asked.body.amount, 2500);
    assert.equal((await admin.get(`/admin/transactions/${t.id}`)).body.status, "succeeded", "nothing moved yet");

    assert.equal((await finance.post(`/admin/approvals/refund/${asked.body.id}`, { approve: true })).status, 403);
    const approvals = await admin.get("/admin/approvals");
    assert.ok(approvals.body.waiting.some((w) => w.id === asked.body.id));
    const alerts = await admin.get("/admin/alerts");
    assert.ok(alerts.body.alerts.some((a) => a.id === "approvals"));

    const ok = await admin.post(`/admin/approvals/refund/${asked.body.id}`, { approve: true });
    assert.equal(ok.body.status, "succeeded");
    assert.equal(ok.body.approvedBy, admin.staff.fullName);
    assert.equal((await admin.get(`/admin/transactions/${t.id}`)).body.status, "refunded");
    assert.equal((await admin.post(`/admin/approvals/refund/${asked.body.id}`, { approve: true })).status, 409);
  });

  test("balance adjustments add to or take from the balance; big ones wait; a rejected one changes nothing", async () => {
    await admin.patch("/admin/settings/payments", { approvalAbove: { USD: 5000 } }); // $50
    const b = await business();
    const balance = async () => (await admin.get(`/admin/merchants/${b.merchant.id}/balance`)).body.test.find((x) => x.currency === "USD")?.available ?? 0;

    const credit = await finance.post(`/admin/merchants/${b.merchant.id}/adjustments`, { mode: "test", currency: "USD", amount: 3000, reason: "Goodwill credit" });
    assert.equal(credit.body.status, "applied");
    assert.equal(await balance(), 3000);
    assert.equal((await finance.post(`/admin/merchants/${b.merchant.id}/adjustments`, { mode: "test", currency: "USD", amount: -4000, reason: "Too much" })).status, 400);

    const big = await finance.post(`/admin/merchants/${b.merchant.id}/adjustments`, { mode: "test", currency: "USD", amount: 9000, reason: "Fee correction" });
    assert.equal(big.body.status, "pending_approval");
    assert.equal(await balance(), 3000);
    assert.equal((await admin.post(`/admin/approvals/adjustment/${big.body.id}`, { approve: false })).body.status, "rejected");
    assert.equal(await balance(), 3000);

    const ledger = (await b.api.get("/panel/balance?mode=test")).body.ledger;
    assert.ok(ledger.some((l) => l.kind === "adjustment" && l.amount === 3000));
    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.post(`/admin/merchants/${b.merchant.id}/adjustments`, { mode: "test", currency: "USD", amount: 100, reason: "Nope" })).status, 403);
  });
});

describe("Blocklist", () => {
  test("a blocked phone can't pay and a blocked email can't sign up; unblocking works", async () => {
    const b = await business();
    const blocked = await admin.post("/admin/blocklist", { kind: "phone", value: "+252 61 999 0000", note: "Chargeback fraud" });
    assert.equal(blocked.status, 201);
    assert.equal(blocked.body.label, "+252 61 ••• 0000");
    assert.equal(blocked.body.valueHash, undefined);

    const refused = await b.v1("POST", "/v1/payments", { amount: 5, currency: "USD", method: gw, phone: "+252619990000" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, "blocked");

    const badEmail = email("fraud");
    const { body: block2 } = await admin.post("/admin/blocklist", { kind: "email", value: badEmail.toUpperCase() });
    assert.equal((await client(server.base).post("/panel/auth/register", newBusiness({ owner: { fullName: "Fraud Person", email: badEmail, password: PASSWORD } }))).status, 403);

    assert.equal((await admin.post("/admin/blocklist", { kind: "phone", value: "not a phone" })).status, 400);
    await admin.delete(`/admin/blocklist/${blocked.body.id}`);
    await admin.delete(`/admin/blocklist/${block2.id}`);
    assert.equal((await b.v1("POST", "/v1/payments", { amount: 5, currency: "USD", method: gw, phone: "+252619990000" })).status, 201);
  });
});

describe("Search, gateway health, notices and emails", () => {
  test("search finds a business, a payment by id and by the customer's phone", async () => {
    const b = await business({ legalName: `Zebra Searchable ${Date.now()}` });
    const t = await paidPayment(b, { phone: "+252 61 777 4321" });

    const byName = await admin.get(`/admin/search?q=${encodeURIComponent("Zebra Searchable")}`);
    assert.ok(byName.body.results.some((r) => r.type === "business" && r.id === b.merchant.id));
    assert.ok((await admin.get(`/admin/search?q=${t.id}`)).body.results.some((r) => r.id === t.id));
    assert.ok((await admin.get(`/admin/search?q=${encodeURIComponent("+252617774321")}`)).body.results.some((r) => r.id === t.id));
    assert.deepEqual((await admin.get("/admin/search?q=a")).body.results, []);
  });

  test("gateway health counts payments per gateway", async () => {
    const res = await admin.get("/admin/gateways-health?mode=test");
    const mine = res.body.data.find((g) => g.code === gw);
    assert.ok(mine.payments24h > 0);
    assert.equal(mine.hours.length, 24);
    assert.equal(typeof mine.successRate24h, "number");
  });

  test("an announcement shows on the dashboard; maintenance lets businesses look but not change", async () => {
    const b = await business();
    await admin.patch("/admin/settings/notices", { announcement: "M-Pesa is slow today", tone: "warning", maintenance: true });
    const me = (await b.api.get("/panel/me")).body;
    assert.equal(me.notices.announcement, "M-Pesa is slow today");
    assert.equal(me.notices.maintenance, true);
    const blocked = await b.api.post("/panel/api-keys", { name: "During maintenance", mode: "test" });
    assert.equal(blocked.status, 503);
    assert.equal(blocked.body.code, "maintenance");
    assert.equal((await b.api.get("/panel/transactions?mode=test")).status, 200);

    await admin.patch("/admin/settings/notices", { announcement: "", maintenance: false });
    assert.equal((await b.api.get("/panel/me")).body.notices.announcement, null);
  });

  test("a payout marked paid emails the owner; a live payout request alerts finance", async () => {
    const b = await business();
    await prisma.merchant.update({ where: { id: b.merchant.id }, data: { status: "active", kybStatus: "approved" } });
    await admin.post(`/admin/merchants/${b.merchant.id}/adjustments`, { mode: "live", currency: "USD", amount: 4000, reason: "Opening balance" });
    const { body: account } = await b.api.post("/panel/payout-accounts", { type: "mobile_wallet", currency: "USD", accountName: "Shop", accountNumber: "+252615551234", walletProvider: "evc_plus" });
    await finance.post(`/admin/payout-accounts/${account.id}/verify`, { verified: true });

    const { body: payout } = await b.api.post("/panel/payouts", { mode: "live", currency: "USD", amount: 1000 });
    assert.ok(await prisma.emailOutbox.findFirst({ where: { toEmail: finance.staff.email, template: "staff_alert" } }));
    await finance.post(`/admin/payouts/${payout.id}/paid`, { reference: "EVC-123" });
    assert.equal((await linkFromLatestEmail(b.email)).mail.template, "payout_paid");
  });
});
