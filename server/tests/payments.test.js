// Payments through the API (POST /v1/payments), the sandbox, the dashboard and admin.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, disconnect, gatewayCode, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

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

// A business with an API key, ready to call /v1.
const business = async (mode = "test") => {
  const b = await signedUpBusiness(server.base);
  // Live keys need an approved business.
  if (mode === "live") await prisma.merchant.update({ where: { id: b.merchant.id }, data: { status: "active", kybStatus: "approved" } });
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode });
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

const pay = (b, body = {}) => b.v1.post("/v1/payments", { amount: 25, currency: "USD", method: gw, phone: "+252 61 555 1234", description: "Order #1042", reference: "INV-1042", ...body });
const check = async (b, id) => (await b.v1.get(`/v1/transactions/${id}`)).body;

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

describe("Taking a payment (POST /v1/payments)", () => {
  test("prompt sent, the sandbox approves, the money is worked out", async () => {
    const b = await business();
    const sent = await pay(b);
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.match(sent.body.id, /^txn_/);
    assert.equal(sent.body.status, "pending");
    assert.equal(sent.body.customer.phone, "+252 61 ••• 1234", "phone is masked");

    await answerNow(sent.body.id);
    const txn = await check(b, sent.body.id);
    assert.equal(txn.status, "succeeded");
    assert.equal(txn.amount, 25);
    assert.equal(txn.fee, 0.88); // gateway 1% (25¢) + ImaraPay 2.5% (62.5¢ → 63¢)
    assert.equal(txn.net, 24.12);
    assert.equal(txn.reference, "INV-1042");
    assert.equal(txn.source, "api");
  });

  test("bad input is refused with a clear message", async () => {
    const b = await business();
    const res = await b.v1.post("/v1/payments", { amount: "25", currency: "XYZ" });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.amount);
    assert.ok(res.body.fields.currency);
    assert.ok(res.body.fields.method);
    assert.ok(res.body.fields.phone);
  });

  test("amounts are in dollars: 0.10 is 10 cents; too many decimals is refused", async () => {
    const b = await business();
    const ok = await pay(b, { amount: 0.1 });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.amount, 0.1);
    assert.equal(Number((await prisma.transaction.findUnique({ where: { id: ok.body.id } })).amount), 10, "stored as cents");

    const tooPrecise = await pay(b, { amount: 0.105 });
    assert.equal(tooPrecise.status, 400);
    assert.ok(tooPrecise.body.fields.amount);
  });

  test("a payment smaller than its fees is refused", async () => {
    const b = await business();
    const small = gatewayCode();
    const made = await admin.post("/admin/gateways", { code: small, name: "Min fee wallet", operator: "Test Co", country: "SO", type: "mobile_money", currencies: ["USD"], commissionBps: 100, feeBps: 100 });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const on = await admin.patch(`/admin/gateways/${small}`, { status: "active", testEnabled: true, minAmount: 1 });
    assert.equal(on.status, 200, JSON.stringify(on.body));
    await prisma.feeRule.updateMany({ where: { method: small }, data: { minFee: 100n } }); // ImaraPay takes at least $1.00

    const res = await pay(b, { method: small, amount: 0.1 });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "amount_too_small");
    assert.match(res.body.message, /fees are/);
  });

  test("a bad phone number is refused before anything is sent", async () => {
    const b = await business();
    const res = await pay(b, { phone: "12abc" });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "invalid_phone");
  });

  test("a gateway that isn't available is refused", async () => {
    const b = await business();
    const res = await pay(b, { method: "no_such_wallet" });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "method_unavailable");
  });

  test("a payment over the plan's limit is refused", async () => {
    const b = await business();
    const res = await pay(b, { amount: 2000 }); // $2,000; Starter allows $1,000 per payment
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "limit_exceeded");
  });

  test("the same Idempotency-Key gives the same payment; a different body is refused", async () => {
    const b = await business();
    const key = `order-${Date.now()}`;
    const body = { amount: 10, currency: "USD", method: gw, phone: "+252615551234" };
    const first = await b.v1.post("/v1/payments", body, { "idempotency-key": key });
    const again = await b.v1.post("/v1/payments", body, { "idempotency-key": key });
    assert.equal(again.body.id, first.body.id);
    assert.equal(again.headers.get("idempotent-replayed"), "true");

    const other = await b.v1.post("/v1/payments", { ...body, amount: 99.99 }, { "idempotency-key": key });
    assert.equal(other.status, 409);
    assert.equal(other.body.code, "idempotency_key_reused");
  });
});

describe("Abuse protection", () => {
  test("the same Idempotency-Key sent twice at the same moment makes only one payment", async () => {
    const b = await business();
    const key = `race-${Date.now()}`;
    const body = { amount: 10, currency: "USD", method: gw, phone: "+252615551234" };
    const results = await Promise.all([1, 2, 3].map(() => b.v1.post("/v1/payments", body, { "idempotency-key": key })));
    assert.ok(results.some((r) => r.status === 201), JSON.stringify(results.map((r) => r.status)));
    assert.equal(await prisma.transaction.count({ where: { merchantId: b.merchant.id } }), 1);
  });

  test("at most 10 prompts to the same phone in 15 minutes", async () => {
    const b = await business();
    for (let i = 0; i < 10; i++) assert.equal((await pay(b, { phone: "+252615557777" })).status, 201);
    const tooMany = await pay(b, { phone: "+252615557777" });
    assert.equal(tooMany.status, 429);
    assert.equal(tooMany.body.code, "rate_limited");
    assert.equal((await pay(b, { phone: "+252615558888" })).status, 201, "another phone still works");
  });
});

describe("Sandbox outcomes (last four digits of the phone)", () => {
  test("not enough money (…0001)", async () => {
    const b = await business();
    const { body: sent } = await pay(b, { phone: "+252615550001" });
    await answerNow(sent.id);
    const txn = await check(b, sent.id);
    assert.equal(txn.status, "failed");
    assert.equal(txn.failure.code, "insufficient_funds");
  });

  test("the customer cancels (…0002)", async () => {
    const b = await business();
    const { body: sent } = await pay(b, { phone: "+252615550002" });
    await answerNow(sent.id);
    assert.equal((await check(b, sent.id)).failure.code, "customer_cancelled");
  });

  test("no answer (…0003) expires when time runs out", async () => {
    const b = await business();
    const { body: sent } = await pay(b, { phone: "+252615550003" });
    await answerNow(sent.id);
    assert.equal((await check(b, sent.id)).status, "pending", "still waiting");

    await timeRunsOut(sent.id);
    assert.equal((await check(b, sent.id)).status, "expired");
  });
});

describe("Live mode", () => {
  test("live payments stop with a clear message until operators are connected", async () => {
    const b = await business("live");
    const live = gatewayCode();
    await admin.post("/admin/gateways", { code: live, name: "Live Wallet", operator: "Live Co", country: "SO", type: "mobile_money", currencies: ["USD"] });
    await admin.put(`/admin/gateways/${live}/accounts/live`, { merchantCode: "1", credentials: { api_key: "x" } });
    await admin.patch(`/admin/gateways/${live}`, { status: "active", liveEnabled: true });

    const res = await pay(b, { method: live, amount: 10 });
    assert.equal(res.status, 503, JSON.stringify(res.body));
    assert.equal(res.body.code, "provider_not_connected");
    assert.equal(await prisma.transaction.count({ where: { merchantId: b.merchant.id } }), 0, "nothing was saved");
  });
});

describe("Dashboard", () => {
  test("transactions list and detail (with the operator calls), and today's numbers", async () => {
    const b = await business();
    const { body: sent } = await pay(b);
    await answerNow(sent.id);

    const list = await b.api.get("/panel/transactions?mode=test");
    assert.equal(list.body.data[0].id, sent.id);
    assert.equal(list.body.data[0].status, "succeeded");

    const detail = await b.api.get(`/panel/transactions/${sent.id}`);
    assert.deepEqual(detail.body.attempts.map((a) => a.action), ["initiate", "status_check"]);
    assert.equal(detail.body.internal, undefined, "ImaraPay's cost isn't shown to the business");

    const stats = await b.api.get("/panel/stats?mode=test");
    const usd = stats.body.data.find((x) => x.currency === "USD");
    assert.equal(usd.todayCount, 1);
    assert.equal(usd.todayVolume, 2500);
    assert.equal(usd.daily.length, 7);

    const balance = await b.api.get("/panel/balance?mode=test");
    assert.equal(balance.status, 200);
    assert.equal(balance.body.balances[0].balance, detail.body.net);
    assert.equal(balance.body.ledger[0].reference_id, sent.id);

    const report = await b.api.get("/panel/reports?mode=test");
    assert.equal(report.status, 200);
    const total = report.body.totals.find((x) => x.currency === "USD");
    assert.equal(total.payments, 1);
    assert.equal(total.volume, 2500);
    assert.equal(total.net, detail.body.net);
    assert.equal(report.body.by_method[0].success_rate, 1);
    assert.equal(report.body.by_day.length, 1);
    assert.equal((await b.api.get("/panel/reports?mode=test&from=2026-12-10&to=2026-12-01")).status, 400);
  });

  test("another business can't see the payment", async () => {
    const b = await business();
    const { body: sent } = await pay(b);
    const other = await business();
    assert.equal((await other.api.get(`/panel/transactions/${sent.id}`)).status, 404);
    assert.equal((await other.v1.get(`/v1/transactions/${sent.id}`)).status, 404);
  });
});

describe("Admin", () => {
  test("sees every payment with ImaraPay's profit, and can cancel a waiting one", async () => {
    const b = await business();
    const { body: sent } = await pay(b, { phone: "+252615550003" }); // never answers

    const list = await admin.get(`/admin/transactions?mode=test&q=${sent.id}`);
    assert.equal(list.body.data[0].merchant.name, "Test Shop Ltd");

    const detail = await admin.get(`/admin/transactions/${sent.id}`);
    assert.equal(detail.body.internal.providerCost, 25); // 1% of $25
    assert.equal(detail.body.internal.profit, 63); // ImaraPay's commission

    assert.equal((await admin.post(`/admin/transactions/${sent.id}/cancel`, { reason: "Customer asked" })).status, 200);
    assert.equal((await check(b, sent.id)).status, "failed");
  });

  test("gateway numbers count payments; a gateway with payments can't be deleted", async () => {
    const b = await business();
    const { body: sent } = await pay(b);
    await answerNow(sent.id);
    await check(b, sent.id);

    const g = (await admin.get("/admin/gateways?mode=test")).body.data.find((x) => x.code === gw);
    assert.ok(g.txn30d >= 1);
    const detail = await admin.get(`/admin/gateways/${gw}?mode=test`);
    assert.ok(detail.body.stats30d[0].payments >= 1);

    assert.equal((await admin.delete(`/admin/gateways/${gw}`)).status, 400);
  });

  test("a merchant with payments is closed, not deleted", async () => {
    const b = await business();
    await pay(b);

    const res = await admin.delete(`/admin/merchants/${b.merchant.id}`, { confirm: "Test Shop Ltd" });
    assert.equal(res.body.result, "closed");
    assert.equal((await admin.get(`/admin/merchants/${b.merchant.id}`)).body.merchant.status, "closed");
  });
});

describe("Admin overview numbers (GET /admin/stats/payments)", () => {
  test("counts payments across businesses; fees only for finance", async () => {
    const b = await business();
    const sent = await pay(b);
    await answerNow(sent.body.id);
    await check(b, sent.body.id);

    const { status, body } = await admin.get("/admin/stats/payments?mode=test");
    assert.equal(status, 200);
    const usd = body.data.find((d) => d.currency === "USD");
    assert.ok(usd.todayVolume >= 2500 && usd.todayCount >= 1);
    assert.equal(usd.daily.length, 14);
    assert.ok(usd.fees30d >= 88, "super admin sees fees");
    assert.ok(body.byMethod.some((m) => m.code === gw && m.count >= 1));

    const support = await signedInStaff(server.base, "support");
    const seen = (await support.get("/admin/stats/payments?mode=test")).body.data.find((d) => d.currency === "USD");
    assert.equal(seen.fees30d, undefined, "support doesn't see fees");
  });
});
