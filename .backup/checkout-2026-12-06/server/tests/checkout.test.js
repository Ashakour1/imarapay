// Step 5 part 1: hosted checkout, the payment engine and the sandbox.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, cleanup, client, disconnect, email, gatewayCode, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

let server;
let admin;
let gw; // a test gateway: USD, operator takes 1%, businesses pay 2.5%

before(async () => {
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
  gw = gatewayCode();
  await admin.post("/admin/gateways", { code: gw, name: "Test Wallet", operator: "Test Telecom", country: "SO", type: "mobile_money", currencies: ["USD"], commissionBps: 100, feeBps: 250 });
  await admin.patch(`/admin/gateways/${gw}`, { status: "active", testEnabled: true });
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

// A business with a test API key, ready to call /v1.
const business = async () => {
  const b = await signedUpBusiness(server.base);
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
  const apiCall = async (method, path, body, headers = {}) => {
    const res = await fetch(`${server.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key.secret}`, ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { ...b, key, v1: { post: (p, body, h) => apiCall("POST", p, body, h), get: (p) => apiCall("GET", p) } };
};

const newSession = (b, body = {}) => b.v1.post("/v1/checkout/sessions", { amount: 2500, currency: "USD", description: "Order #1042", reference: "INV-1042", successUrl: "https://shop.example/thanks", cancelUrl: "https://shop.example/cart", ...body });

// The hosted page is public: no cookies, no key.
const page = {
  get: async (id) => {
    const res = await fetch(`${server.base}/checkout/${id}`);
    return { status: res.status, body: await res.json() };
  },
  pay: async (id, body) => {
    const res = await fetch(`${server.base}/checkout/${id}/pay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  },
};

// The sandbox answers after a few seconds; tests move the clock instead of waiting.
const answerNow = (txnId) => prisma.transaction.update({ where: { id: txnId }, data: { createdAt: new Date(Date.now() - 10000) } });
const timeRunsOut = (txnId) => prisma.transaction.update({ where: { id: txnId }, data: { createdAt: new Date(Date.now() - 600000), expiresAt: new Date(Date.now() - 1000) } });

describe("API keys on /v1", () => {
  test("no key, a bad key or a revoked key is refused", async () => {
    const none = await fetch(`${server.base}/v1/transactions`);
    assert.equal(none.status, 401);
    assert.equal((await none.json()).code, "missing_api_key");

    const bad = await fetch(`${server.base}/v1/transactions`, { headers: { authorization: "Bearer sk_test_nottherealkeyatall1234567" } });
    assert.equal(bad.status, 401);

    const b = await business();
    await b.api.post(`/panel/api-keys/${b.key.id}/revoke`);
    assert.equal((await b.v1.get("/v1/transactions")).status, 401);
  });
});

describe("Creating a checkout page (POST /v1/checkout/sessions)", () => {
  test("returns a URL to send the customer to", async () => {
    const b = await business();
    const res = await newSession(b);

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.id, /^cs_[0-9A-Za-z]{32}$/);
    assert.match(res.body.url, new RegExp(`/c/${res.body.id}$`));
    assert.equal(res.body.status, "open");
    assert.equal(res.body.amount, 2500);
    assert.equal(res.body.mode, "test");
  });

  test("bad input is refused with a clear message", async () => {
    const b = await business();
    const res = await b.v1.post("/v1/checkout/sessions", { amount: "25", currency: "XYZ" });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.amount);
    assert.ok(res.body.fields.currency);
  });

  test("a gateway that isn't available is refused", async () => {
    const b = await business();
    const res = await newSession(b, { methods: ["no_such_wallet"] });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "method_unavailable");
  });

  test("the same Idempotency-Key gives the same page; a different body is refused", async () => {
    const b = await business();
    const key = `order-${Date.now()}`;
    const a = await b.v1.post("/v1/checkout/sessions", { amount: 1000, currency: "USD" }, { "idempotency-key": key });
    const again = await b.v1.post("/v1/checkout/sessions", { amount: 1000, currency: "USD" }, { "idempotency-key": key });
    assert.equal(again.body.id, a.body.id);
    assert.equal(again.headers.get("idempotent-replayed"), "true");

    const other = await b.v1.post("/v1/checkout/sessions", { amount: 9999, currency: "USD" }, { "idempotency-key": key });
    assert.equal(other.status, 409);
    assert.equal(other.body.code, "idempotency_key_reused");
  });
});

describe("The hosted page (/checkout/:id)", () => {
  test("shows the business, amount and ways to pay, and nothing private", async () => {
    const b = await business();
    const { body: s } = await newSession(b);

    const res = await page.get(s.id);
    assert.equal(res.status, 200);
    assert.equal(res.body.merchant.name, "Test Shop Ltd");
    assert.equal(res.body.amount, 2500);
    assert.ok(res.body.methods.some((m) => m.code === gw));
    assert.equal(res.body.payment, null);
    assert.equal(res.body.merchant.id, undefined);
    assert.equal(res.body.apiKeyId, undefined);
  });

  test("an unknown page is 404", async () => {
    assert.equal((await page.get("cs_doesnotexist000000000000000000")).status, 404);
  });

  test("paying: prompt sent, the sandbox approves, the page is paid", async () => {
    const b = await business();
    const { body: s } = await newSession(b);

    const sent = await page.pay(s.id, { method: gw, phone: "+252 61 555 1234" });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.equal(sent.body.payment.status, "pending");
    assert.equal(sent.body.payment.phone, "+252 61 ••• 1234", "phone is masked");

    await answerNow(sent.body.payment.id);
    const done = await page.get(s.id);
    assert.equal(done.body.status, "paid");
    assert.equal(done.body.payment.status, "succeeded");
    assert.match(done.body.successUrl, /^https:\/\/shop\.example\/thanks\?session_id=cs_/);

    // The business sees it, with the money worked out.
    const session = await b.v1.get(`/v1/checkout/sessions/${s.id}`);
    assert.equal(session.body.status, "paid");
    const txn = await b.v1.get(`/v1/transactions/${session.body.transactionId}`);
    assert.equal(txn.body.status, "succeeded");
    assert.equal(txn.body.fee, 63); // 2.5% of $25.00 = 62.5¢, rounded
    assert.equal(txn.body.net, 2437);
    assert.equal(txn.body.reference, "INV-1042");
    assert.equal(txn.body.source, "checkout");
  });

  test("not enough money (…0001), then a retry with another phone succeeds", async () => {
    const b = await business();
    const { body: s } = await newSession(b);

    const first = await page.pay(s.id, { method: gw, phone: "+252615550001" });
    await answerNow(first.body.payment.id);
    const failed = await page.get(s.id);
    assert.equal(failed.body.status, "open", "the page stays open for another try");
    assert.equal(failed.body.payment.status, "failed");
    assert.equal(failed.body.payment.failure.code, "insufficient_funds");

    const second = await page.pay(s.id, { method: gw, phone: "+252615559999" });
    await answerNow(second.body.payment.id);
    assert.equal((await page.get(s.id)).body.status, "paid");
  });

  test("the customer cancels (…0002)", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615550002" });
    await answerNow(sent.body.payment.id);
    assert.equal((await page.get(s.id)).body.payment.failure.code, "customer_cancelled");
  });

  test("no answer (…0003) expires when time runs out", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615550003" });

    await answerNow(sent.body.payment.id);
    assert.equal((await page.get(s.id)).body.payment.status, "pending", "still waiting");

    await timeRunsOut(sent.body.payment.id);
    assert.equal((await page.get(s.id)).body.payment.status, "expired");
  });

  test("one prompt at a time; a paid page can't be paid again", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615551234" });

    const twice = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, "payment_in_progress");

    await answerNow(sent.body.payment.id);
    const paidAgain = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    assert.equal(paidAgain.status, 409);
    assert.equal(paidAgain.body.code, "already_paid");
  });

  test("a bad phone number is refused before anything is sent", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const res = await page.pay(s.id, { method: gw, phone: "12abc" });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "invalid_phone");
  });

  test("an expired page can't be paid", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    await prisma.checkoutSession.update({ where: { id: s.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    assert.equal((await page.get(s.id)).body.status, "expired");
    const res = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    assert.equal(res.status, 410);
  });

  test("a payment over the plan's limit is refused", async () => {
    const b = await business();
    const { body: s } = await newSession(b, { amount: 200000 }); // $2,000; Starter allows $1,000 per payment
    const res = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "limit_exceeded");
  });

  test("a gateway not offered on the page is refused", async () => {
    const b = await business();
    const other = gatewayCode();
    await admin.post("/admin/gateways", { code: other, name: "Other Wallet", operator: "Other Co", country: "SO", type: "mobile_money", currencies: ["USD"] });
    await admin.patch(`/admin/gateways/${other}`, { status: "active", testEnabled: true });

    const { body: s } = await newSession(b, { methods: [gw] });
    assert.deepEqual((await page.get(s.id)).body.methods.map((m) => m.code), [gw]);
    assert.equal((await page.pay(s.id, { method: other, phone: "+252615551234" })).status, 400);
  });
});

describe("Live mode", () => {
  test("live payments stop with a clear message until operators are connected", async () => {
    const b = await signedUpBusiness(server.base);
    await prisma.merchant.update({ where: { id: b.merchant.id }, data: { status: "active", kybStatus: "approved" } });
    const live = gatewayCode();
    await admin.post("/admin/gateways", { code: live, name: "Live Wallet", operator: "Live Co", country: "SO", type: "mobile_money", currencies: ["USD"] });
    await admin.put(`/admin/gateways/${live}/accounts/live`, { merchantCode: "1", credentials: { api_key: "x" } });
    await admin.patch(`/admin/gateways/${live}`, { status: "active", liveEnabled: true });

    const { body: s } = await b.api.post("/panel/payment-links", { mode: "live", amount: 1000, currency: "USD", description: "Live test", methods: [live] });
    const res = await page.pay(s.id, { method: live, phone: "+252615551234" });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, "provider_not_connected");
    assert.equal(await prisma.transaction.count({ where: { checkoutSessionId: s.id } }), 0, "nothing was saved");
  });
});

describe("Dashboard", () => {
  test("payment links: create, list, and viewers can't create", async () => {
    const b = await business();
    const res = await b.api.post("/panel/payment-links", { mode: "test", amount: 1500, currency: "USD", description: "Phone repair" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.source, "dashboard");

    const list = await b.api.get("/panel/payment-links?mode=test");
    assert.ok(list.body.data.some((s) => s.id === res.body.id));

    const { default: bcrypt } = await import("bcryptjs");
    const viewerEmail = email("viewer");
    await prisma.merchantUser.create({ data: { merchantId: b.merchant.id, fullName: "V", email: viewerEmail, role: "viewer", passwordHash: await bcrypt.hash(PASSWORD, 4) } });
    const viewer = client(server.base);
    await viewer.post("/panel/auth/login", { email: viewerEmail, password: PASSWORD });
    assert.equal((await viewer.post("/panel/payment-links", { mode: "test", amount: 1500, currency: "USD", description: "Nope" })).status, 403);
  });

  test("transactions list and detail (with the operator calls), and today's numbers", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    await answerNow(sent.body.payment.id);

    const list = await b.api.get("/panel/transactions?mode=test");
    assert.equal(list.body.data[0].id, sent.body.payment.id);
    assert.equal(list.body.data[0].status, "succeeded");

    const detail = await b.api.get(`/panel/transactions/${sent.body.payment.id}`);
    assert.deepEqual(detail.body.attempts.map((a) => a.action), ["initiate", "status_check"]);
    assert.equal(detail.body.internal, undefined, "ImaraPay's cost isn't shown to the business");

    const stats = await b.api.get("/panel/stats?mode=test");
    const usd = stats.body.data.find((x) => x.currency === "USD");
    assert.equal(usd.todayCount, 1);
    assert.equal(usd.todayVolume, 2500);
    assert.equal(usd.daily.length, 7);
  });

  test("another business can't see the payment", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    const other = await business();
    assert.equal((await other.api.get(`/panel/transactions/${sent.body.payment.id}`)).status, 404);
    assert.equal((await other.v1.get(`/v1/transactions/${sent.body.payment.id}`)).status, 404);
  });
});

describe("Admin", () => {
  test("sees every payment with ImaraPay's profit, and can cancel a waiting one", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615550003" }); // never answers

    const list = await admin.get(`/admin/transactions?mode=test&q=${sent.body.payment.id}`);
    assert.equal(list.body.data[0].merchant.name, "Test Shop Ltd");

    const detail = await admin.get(`/admin/transactions/${sent.body.payment.id}`);
    assert.equal(detail.body.internal.providerCost, 25); // 1% of $25
    assert.equal(detail.body.internal.profit, 38);

    assert.equal((await admin.post(`/admin/transactions/${sent.body.payment.id}/cancel`, { reason: "Customer asked" })).status, 200);
    assert.equal((await page.get(s.id)).body.payment.status, "failed");
  });

  test("gateway numbers count payments; a gateway with payments can't be deleted", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    const sent = await page.pay(s.id, { method: gw, phone: "+252615551234" });
    await answerNow(sent.body.payment.id);
    await page.get(s.id);

    const g = (await admin.get("/admin/gateways?mode=test")).body.data.find((x) => x.code === gw);
    assert.ok(g.txn30d >= 1);
    const detail = await admin.get(`/admin/gateways/${gw}?mode=test`);
    assert.ok(detail.body.stats30d[0].payments >= 1);

    assert.equal((await admin.delete(`/admin/gateways/${gw}`)).status, 400);
  });

  test("a merchant with payments is closed, not deleted", async () => {
    const b = await business();
    const { body: s } = await newSession(b);
    await page.pay(s.id, { method: gw, phone: "+252615551234" });

    const res = await admin.delete(`/admin/merchants/${b.merchant.id}`, { confirm: "Test Shop Ltd" });
    assert.equal(res.body.result, "closed");
    assert.equal((await admin.get(`/admin/merchants/${b.merchant.id}`)).body.merchant.status, "closed");
  });
});
