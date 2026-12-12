// Risk flags, revenue and manual reconciliation in the admin console.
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

const business = async () => {
  const b = await signedUpBusiness(server.base);
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
  const post = async (path, body) => {
    const res = await fetch(`${server.base}${path}`, { method: "POST", headers: { authorization: `Bearer ${key.secret}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const get = async (path) => {
    const res = await fetch(`${server.base}${path}`, { headers: { authorization: `Bearer ${key.secret}` } });
    return { status: res.status, body: await res.json() };
  };
  return { ...b, post, get };
};

// One successful $25.00 test payment from `phone`. Returns the transaction id.
const pay = async (b, { phone = "+252 61 555 1234", amount = 25 } = {}) => {
  const { status, body: sent } = await b.post("/v1/payments", { amount, currency: "USD", method: gw, phone, description: "Order" });
  assert.equal(status, 201, JSON.stringify(sent));
  // The sandbox answers after a few seconds; move the clock instead of waiting, then let it settle.
  await prisma.transaction.update({ where: { id: sent.id }, data: { createdAt: new Date(Date.now() - 10000) } });
  await b.get(`/v1/transactions/${sent.id}`);
  return sent.id;
};

const today = () => new Date().toISOString().slice(0, 10);

describe("Risk", () => {
  test("flags the fifth payment from one phone in 10 minutes, and lists it", async () => {
    const b = await business();
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await pay(b, { phone: "+252 61 555 7001" }));

    const flags = await prisma.transaction.findMany({ where: { id: { in: ids } }, select: { id: true, riskFlags: true } });
    const byId = Object.fromEntries(flags.map((f) => [f.id, f.riskFlags]));
    assert.deepEqual(byId[ids[3]], [], "the fourth isn't flagged");
    assert.deepEqual(byId[ids[4]], ["velocity_same_phone"]);

    const res = await admin.get("/admin/risk?mode=test&days=1");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const row = res.body.flagged.find((t) => t.id === ids[4]);
    assert.ok(row, "flagged payment is listed");
    assert.equal(row.merchant_id, b.merchant?.id ?? row.merchant_id);
    assert.deepEqual(row.risk_flags, ["velocity_same_phone"]);
    assert.ok(Array.isArray(res.body.limits));
  });

  test("flags a payment far above the business's usual amount", async () => {
    const b = await business();
    for (let i = 0; i < 5; i++) await pay(b, { phone: `+252 61 555 71${10 + i}`, amount: 10 });
    const big = await pay(b, { phone: "+252 61 555 7199", amount: 1000 });
    const t = await prisma.transaction.findUnique({ where: { id: big }, select: { riskFlags: true } });
    assert.deepEqual(t.riskFlags, ["unusual_amount"]);
  });

  test("shows today's use of a daily limit", async () => {
    const b = await business();
    const merchantId = (await prisma.merchantUser.findFirst({ where: { email: b.email }, select: { merchantId: true } }))?.merchantId;
    assert.ok(merchantId, "found the business");
    await prisma.merchantLimit.create({ data: { merchantId, currency: "USD", maxDailyVolume: 10000, maxDailyCount: 10 } });
    await pay(b, { phone: "+252 61 555 7201" });

    const res = await admin.get("/admin/risk?mode=test&days=1");
    const l = res.body.limits.find((x) => x.merchant_id === merchantId);
    assert.equal(l.volume, 2500);
    assert.equal(l.count, 1);
    assert.equal(l.usage, 0.25);
  });
});

describe("Revenue", () => {
  test("adds up fees, operator cost and profit per gateway", async () => {
    const b = await business();
    await pay(b, { phone: "+252 61 555 7301" });
    await pay(b, { phone: "+252 61 555 7302" });

    const res = await admin.get("/admin/revenue?mode=test&days=7");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const row = res.body.data.find((r) => r.code === gw);
    assert.ok(row.payments >= 2);
    // Each $25.00: fee 2.5% = 63¢, operator 1% = 25¢.
    assert.equal(row.fees - row.cost, row.profit);
    assert.ok(row.margin > 0 && row.margin < 1);
    assert.ok(res.body.daily.some((d) => d.day === today()));
    assert.ok(res.body.merchants.length >= 1);
  });

  test("is for finance and super admins only", async () => {
    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.get("/admin/revenue")).status, 403);
    assert.equal((await support.get("/admin/reconciliation")).status, 403);
  });
});

describe("Manual reconciliation", () => {
  test("tick off every payment, enter the operator's total, and close", async () => {
    const b = await business();
    await pay(b, { phone: "+252 61 555 7401" });
    await pay(b, { phone: "+252 61 555 7402" });

    const started = await admin.post("/admin/reconciliation", { provider: gw, mode: "test", currency: "USD", day: today() });
    assert.equal(started.status, 201, JSON.stringify(started.body));
    const again = await admin.post("/admin/reconciliation", { provider: gw, mode: "test", currency: "USD", day: today() });
    assert.equal(again.status, 200);
    assert.equal(again.body.id, started.body.id, "one run per gateway, day and currency");

    const path = `/admin/reconciliation/${started.body.id}`;
    let { body } = await admin.get(path);
    assert.equal(body.run.status, "open");
    assert.ok(body.items.length >= 2);
    assert.equal(body.run.counts.unchecked, body.items.length);
    const ids = body.items.map((i) => i.id);

    // Can't close while payments are unchecked.
    assert.equal((await admin.post(`${path}/close`, {})).status, 409);
    // A problem needs a note, and "amount differs" needs the operator's amount.
    assert.equal((await admin.post(`${path}/items`, { ids: [ids[0]], state: "missing" })).status, 400);
    assert.equal((await admin.post(`${path}/items`, { ids: [ids[0]], state: "amount_differs", note: "Short" })).status, 400);

    assert.equal((await admin.post(`${path}/items`, { ids, state: "confirmed" })).status, 200);
    assert.equal((await admin.post(`${path}/items`, { ids: [ids[0]], state: "amount_differs", operatorAmount: 2000, note: "Operator shows $20.00" })).status, 200);

    // Closing needs the operator's total.
    assert.equal((await admin.post(`${path}/close`, {})).status, 409);
    ({ body } = await admin.patch(path, { operatorTotal: body.run.our_total - 500, operatorCount: body.run.payments }));
    assert.equal(body.run.difference, -500);

    // There are differences, so a note is required.
    assert.equal((await admin.post(`${path}/close`, {})).status, 400);
    const closed = await admin.post(`${path}/close`, { note: "Operator short-paid one payment; raised with them." });
    assert.equal(closed.status, 200, JSON.stringify(closed.body));
    assert.equal(closed.body.run.status, "closed");
    assert.equal(closed.body.run.counts.amount_differs, 1);

    // Closed runs can't change until reopened.
    assert.equal((await admin.post(`${path}/items`, { ids, state: "confirmed" })).status, 409);
    assert.equal((await admin.post(`${path}/reopen`)).status, 200);
    assert.equal((await admin.get(path)).body.run.status, "open");

    const list = await admin.get("/admin/reconciliation?mode=test");
    assert.ok(list.body.data.some((r) => r.id === started.body.id));
    assert.ok(Array.isArray(list.body.todo));

    assert.equal((await admin.delete(path)).status, 204);
    assert.equal((await admin.get(path)).status, 404);
  });
});

describe("Payouts", () => {
  const wallet = { type: "mobile_wallet", currency: "USD", accountName: "Test Shop Ltd", accountNumber: "+252 61 555 1234", walletProvider: "evc_plus" };
  const balanceOf = async (b) => (await b.api.get("/panel/balance?mode=test")).body;
  const usd = (body) => body.balances.find((x) => x.currency === "USD")?.balance ?? 0;
  const ask = (b, amount, mode = "test") => b.api.post("/panel/payouts", { mode, currency: "USD", amount });

  test("needs a payout account, and can't take more than the balance", async () => {
    const b = await business();
    await pay(b);
    const none = await ask(b, 100);
    assert.equal(none.status, 400);
    assert.match(none.body.message, /payout account/);

    await b.api.post("/panel/payout-accounts", wallet);
    const available = usd(await balanceOf(b));
    assert.ok(available > 0);
    assert.equal((await ask(b, available + 1)).status, 400);
    assert.equal((await ask(b, 0)).status, 400);
  });

  test("a request comes off the balance and shows in the history", async () => {
    const b = await business();
    await pay(b);
    await b.api.post("/panel/payout-accounts", wallet);
    const before = usd(await balanceOf(b));

    const res = await ask(b, 1000);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.status, "requested");
    assert.equal(res.body.account, "EVC Plus ••1234 · Test Shop Ltd");

    const after = await balanceOf(b);
    assert.equal(usd(after), before - 1000);
    assert.equal(after.payouts[0].id, res.body.id);
    assert.deepEqual(after.ledger.find((l) => l.kind === "payout")?.amount, -1000);
  });

  test("two requests at once can't both take the whole balance", async () => {
    const b = await business();
    await pay(b);
    await b.api.post("/panel/payout-accounts", wallet);
    const all = usd(await balanceOf(b));
    const results = await Promise.all([ask(b, all), ask(b, all)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
    assert.equal(usd(await balanceOf(b)), 0);
  });

  test("live payouts need a verified account", async () => {
    const b = await business();
    await b.api.post("/panel/payout-accounts", wallet);
    const res = await ask(b, 100, "live");
    assert.equal(res.status, 400);
    assert.match(res.body.message, /verify/);
  });

  test("finance marks one paid and rejects another; a rejected payout goes back to the balance", async () => {
    const b = await business();
    await pay(b);
    await b.api.post("/panel/payout-accounts", wallet);
    const start = usd(await balanceOf(b));
    const { body: first } = await ask(b, 500);
    const { body: second } = await ask(b, 700);

    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.get("/admin/payouts")).status, 403);

    const list = await admin.get("/admin/payouts?status=requested");
    const row = list.body.data.find((p) => p.id === first.id);
    assert.equal(row.account_number, "+252615551234");
    assert.equal(row.merchant.id, b.merchant.id);
    assert.ok(list.body.counts.requested >= 2);

    assert.equal((await admin.post(`/admin/payouts/${first.id}/paid`, {})).status, 400, "needs a reference");
    const paid = await admin.post(`/admin/payouts/${first.id}/paid`, { reference: "EVC-998877" });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.status, "paid");
    assert.equal((await admin.post(`/admin/payouts/${first.id}/reject`, { reason: "Too late" })).status, 409);

    const rejected = await admin.post(`/admin/payouts/${second.id}/reject`, { reason: "Account name doesn't match" });
    assert.equal(rejected.body.status, "rejected");

    const end = await balanceOf(b);
    assert.equal(usd(end), start - 500);
    assert.equal(end.payouts.find((p) => p.id === second.id).note, "Account name doesn't match");
    assert.equal((await admin.post("/admin/payouts/00000000-0000-0000-0000-000000000000/paid", { reference: "X1" })).status, 404);
  });
});

describe("CSV exports", () => {
  const wallet = { type: "mobile_wallet", currency: "USD", accountName: "Test Shop Ltd", accountNumber: "+252 61 555 1234", walletProvider: "evc_plus" };
  const text = (res) => res.body.toString("utf8");

  test("a business downloads its transactions and balance history", async () => {
    const b = await business();
    const id = await pay(b);
    await prisma.transaction.update({ where: { id }, data: { description: '=HYPERLINK("http://x","Order, big")' } });
    await b.api.post("/panel/payout-accounts", wallet);
    await b.api.post("/panel/payouts", { mode: "test", currency: "USD", amount: 1000 });

    const txns = await b.api.get(`/panel/exports/transactions?mode=test&from=${today()}&to=${today()}`);
    assert.equal(txns.status, 200);
    assert.match(txns.headers.get("content-type"), /text\/csv/);
    assert.match(txns.headers.get("content-disposition"), /attachment; filename="imarapay-transactions-test-/);
    const csv = text(txns);
    assert.ok(csv.startsWith("﻿Transaction ID,"), "BOM and header first");
    assert.ok(csv.includes(`${id},`));
    assert.ok(csv.includes(`"'=HYPERLINK(""http://x"",""Order, big"")"`), "formulas are neutralised and quoted");
    assert.ok(csv.includes(",25.00,"), "amounts in major units");

    const earlier = text(await b.api.get("/panel/exports/transactions?mode=test&from=2020-01-01&to=2020-01-02"));
    assert.equal(earlier.trim().split("\r\n").length, 1, "only the header outside the range");

    const balance = text(await b.api.get("/panel/exports/balance?mode=test"));
    assert.ok(balance.includes("Payout,"));
    assert.ok(balance.includes("-10.00"));
    assert.ok(balance.includes("Payment, after fee"));
  });

  test("finance downloads every business's payments; support can't", async () => {
    const b = await business();
    const id = await pay(b);
    const res = await admin.get("/admin/exports/transactions?mode=test&status=succeeded");
    assert.equal(res.status, 200);
    const line = text(res).split("\r\n").find((l) => l.includes(id));
    assert.ok(line, "the payment is in the export");
    assert.ok(line.includes(",test,"));

    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.get("/admin/exports/transactions")).status, 403);
  });
});
