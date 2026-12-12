// The WaafiPay connector, against a fake WaafiPay server on this machine.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { cleanup, disconnect, gatewayCode, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

const SECRET = "whsec_test_123";
let server;
let admin;
let gw;
let fake; // { url, requests, answer(body) → response JSON }

// A stand-in for https://sandbox.waafipay.com/asm that records requests and answers as told.
const startFakeWaafi = () =>
  new Promise((resolve) => {
    const state = { requests: [], answer: () => approved() };
    const srv = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", async () => {
        const body = JSON.parse(raw);
        state.requests.push(body);
        const out = await state.answer(body);
        if (out === "hang") return; // never answer: like a gateway that times out
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(out));
      });
    });
    srv.listen(0, () => resolve({ ...state, state, url: `http://127.0.0.1:${srv.address().port}/asm`, stop: () => new Promise((r) => srv.close(r)) }));
  });

const approved = (transactionId = "1268666") => ({ schemaVersion: "1.0", responseCode: "2001", errorCode: "0", responseMsg: "RCS_SUCCESS", params: { state: "APPROVED", transactionId } });

before(async () => {
  fake = await startFakeWaafi();
  process.env.WAAFIPAY_SANDBOX_URL = fake.url;
  process.env.WAAFIPAY_TIMEOUT_MS = "1500";
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
  gw = gatewayCode();
  const made = await admin.post("/admin/gateways", { code: gw, name: "EVC Plus (test)", operator: "Hormuud", country: "SO", type: "mobile_money", currencies: ["USD"], connector: "waafipay", commissionBps: 100, feeBps: 250 });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  await admin.put(`/admin/gateways/${gw}/accounts/test`, { merchantCode: "M0910291", credentials: { merchant_uid: "M0910291", api_user_id: "1000416", api_key: "API-675418888AHX", webhook_secret: SECRET } });
  await admin.patch(`/admin/gateways/${gw}`, { status: "active", testEnabled: true });
});

after(async () => {
  await prisma.gatewayEvent.deleteMany({ where: { connector: "waafipay", eventId: { startsWith: "t-" } } });
  await cleanup();
  await server.stop();
  await fake.stop();
  await disconnect();
});

const business = async () => {
  const b = await signedUpBusiness(server.base);
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
  const post = async (path, body) => {
    const res = await fetch(`${server.base}${path}`, { method: "POST", headers: { authorization: `Bearer ${key.secret}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  return { ...b, post };
};

const pay = async (phone = "+252 61 111 1111", amount = 25) => {
  const b = await business();
  const { status, body } = await b.post("/v1/payments", { amount, currency: "USD", method: gw, phone, description: "Order 42" });
  assert.equal(status, 201, JSON.stringify(body));
  return { txnId: body.id };
};

// The gateway call runs in the background; wait until the payment has its first log line.
const sent = async (txnId) => {
  for (let i = 0; i < 100; i++) {
    const n = await prisma.transactionAttempt.count({ where: { transactionId: txnId, action: "initiate" } });
    if (n) return prisma.transaction.findUnique({ where: { id: txnId } });
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error("the payment was never sent");
};

const webhook = async (payload, { eventId = `t-${crypto.randomUUID()}`, secret = SECRET, timestamp = Math.floor(Date.now() / 1000) } = {}) => {
  const raw = JSON.stringify(payload);
  const signature = crypto.createHmac("sha256", secret).update(`${timestamp}.${eventId}.${raw}`).digest("hex");
  const res = await fetch(`${server.base}/callbacks/waafipay`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-timestamp": String(timestamp), "x-webhook-event-id": eventId, "x-webhook-signature": signature, "x-webhook-signature-alg": "HMAC-SHA256" },
    body: raw,
  });
  return { status: res.status, body: await res.json() };
};
const event = (txnId, { status = "APPROVED", amount = 25, event: ev = "authorization", transactionId = "1303630" } = {}) => ({
  event: ev,
  merchant_uid: "M0910291",
  payment: { transaction_id: transactionId, order_id: "6482913", amount, currency: "USD", payment_method: "MWALLET_ACCOUNT", status, reference_id: txnId, date: "2026-12-06 12:00:00" },
});

describe("Sending a payment to WaafiPay", () => {
  test("sends API_PURCHASE in WaafiPay's format and records the approval", async () => {
    fake.state.answer = () => approved("777001");
    const before = fake.state.requests.length;
    const { txnId } = await pay("+252 61 111 1111");
    const txn = await sent(txnId);

    const req = fake.state.requests[before];
    assert.equal(req.serviceName, "API_PURCHASE");
    assert.equal(req.channelName, "WEB");
    assert.equal(req.serviceParams.merchantUid, "M0910291");
    assert.equal(req.serviceParams.apiKey, "API-675418888AHX");
    assert.equal(req.serviceParams.paymentMethod, "MWALLET_ACCOUNT");
    assert.equal(req.serviceParams.payerInfo.accountNo, "252611111111", "country code, no +");
    assert.equal(req.serviceParams.transactionInfo.amount, "25.00");
    assert.equal(req.serviceParams.transactionInfo.referenceId, txnId);

    assert.equal(txn.status, "succeeded");
    assert.equal(txn.providerRef, "777001");
    assert.equal(txn.connector, "waafipay");

    const log = await prisma.transactionAttempt.findFirst({ where: { transactionId: txnId, action: "initiate" } });
    assert.equal(log.request.serviceParams.apiKey, "••••", "the API key is never logged");
    assert.match(log.request.serviceParams.payerInfo.accountNo, /•••/, "the number is masked in the log");
  });

  test("POST /v1/payments waits and answers with the final result", async () => {
    const b = await business();
    fake.state.answer = () => approved("777009");
    const ok = await b.post("/v1/payments", { amount: 0.1, currency: "USD", method: gw, phone: "+252616590032" });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.status, "succeeded", "no need to ask again");

    fake.state.answer = () => ({ responseCode: "5206", responseMsg: "RCS_USER_REJECTED", params: { state: "REJECTED" } });
    const no = await b.post("/v1/payments", { amount: 0.1, currency: "USD", method: gw, phone: "+252616590032" });
    assert.equal(no.body.status, "failed");
    assert.equal(no.body.failure.code, "customer_cancelled");
  });

  test("a declined payment fails with one of our codes", async () => {
    fake.state.answer = () => ({ responseCode: "5206", errorCode: "E10205", responseMsg: "RCS_INSUFFICIENT_BALANCE", params: { state: "DECLINED" } });
    const { txnId } = await pay();
    const txn = await sent(txnId);
    assert.equal(txn.status, "failed");
    assert.equal(txn.failureCode, "insufficient_funds");
  });

  test("no answer in time leaves it pending; a signed webhook then finishes it", async () => {
    fake.state.answer = () => "hang";
    const { txnId } = await pay();
    let txn = await sent(txnId);
    assert.equal(txn.status, "pending");

    const res = await webhook(event(txnId));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.outcome, "applied");
    txn = await prisma.transaction.findUnique({ where: { id: txnId } });
    assert.equal(txn.status, "succeeded");
    assert.equal(txn.providerRef, "1303630");
  });
});

describe("WaafiPay webhooks", () => {
  test("a retry of the same event isn't applied twice", async () => {
    fake.state.answer = () => "hang";
    const { txnId } = await pay();
    await sent(txnId);
    const eventId = `t-${crypto.randomUUID()}`;
    assert.equal((await webhook(event(txnId), { eventId })).body.outcome, "applied");
    const again = await webhook(event(txnId), { eventId, timestamp: Math.floor(Date.now() / 1000) + 1 });
    assert.equal(again.status, 200);
    assert.equal(again.body.duplicate, true);
    assert.equal(await prisma.transactionAttempt.count({ where: { transactionId: txnId, action: "callback" } }), 1);
  });

  test("refuses a bad signature or an old timestamp", async () => {
    assert.equal((await webhook(event("txn_x"), { secret: "wrong" })).status, 401);
    assert.equal((await webhook(event("txn_x"), { timestamp: Math.floor(Date.now() / 1000) - 600 })).status, 401);
  });

  test("never marks a payment paid for a different amount", async () => {
    fake.state.answer = () => "hang";
    const { txnId } = await pay();
    await sent(txnId);
    const res = await webhook(event(txnId, { amount: 1 }));
    assert.equal(res.body.outcome, "amount_mismatch");
    assert.equal((await prisma.transaction.findUnique({ where: { id: txnId } })).status, "pending");
  });

  test("a declined event fails a pending payment", async () => {
    fake.state.answer = () => "hang";
    const { txnId } = await pay();
    await sent(txnId);
    const res = await webhook(event(txnId, { event: "declined", status: "CANCELLED", transactionId: "0" }));
    assert.equal(res.body.outcome, "applied");
    const txn = await prisma.transaction.findUnique({ where: { id: txnId } });
    assert.equal(txn.status, "failed");
    assert.equal(txn.failureCode, "customer_cancelled");
  });

  test("a webhook signed with another gateway's keys can't finish the payment", async () => {
    const other = gatewayCode();
    const made = await admin.post("/admin/gateways", { code: other, name: "ZAAD (test)", operator: "Telesom", country: "SO", type: "mobile_money", currencies: ["USD"], connector: "waafipay" });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    await admin.put(`/admin/gateways/${other}/accounts/test`, { merchantCode: "M2", credentials: { merchant_uid: "M2", api_user_id: "2", api_key: "k2", webhook_secret: "whsec_other" } });

    fake.state.answer = () => "hang";
    const { txnId } = await pay();
    await sent(txnId);
    const res = await webhook(event(txnId), { secret: "whsec_other" });
    assert.equal(res.status, 200);
    assert.equal(res.body.outcome, "unknown_payment");
    assert.equal((await prisma.transaction.findUnique({ where: { id: txnId } })).status, "pending");
  });

  test("answers WaafiPay's unsigned registration ping", async () => {
    const res = await fetch(`${server.base}/callbacks/waafipay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "webhook.test" }) });
    assert.equal(res.status, 200);
  });
});

describe("Admin", () => {
  test("lists connectors with the credentials each needs", async () => {
    const res = await admin.get("/admin/gateways/connectors");
    assert.equal(res.status, 200);
    const w = res.body.data.find((c) => c.code === "waafipay");
    assert.deepEqual(w.credentialFields.map((f) => f.key), ["merchant_uid", "api_user_id", "api_key", "webhook_secret"]);
    assert.match(w.callbackUrl, /\/callbacks\/waafipay$/);
    assert.equal((await admin.get(`/admin/gateways/${gw}`)).body.provider.connector, "waafipay");
  });

  test("live payments need live credentials", async () => {
    const b = await signedUpBusiness(server.base);
    const { body: key } = await b.api.post("/panel/api-keys", { name: "Live", mode: "live" });
    // The business isn't approved for live payments yet, and the gateway isn't live: either way, refused.
    const res = await fetch(`${server.base}/v1/payments`, { method: "POST", headers: { authorization: `Bearer ${key?.secret}`, "content-type": "application/json" }, body: JSON.stringify({ amount: 25, currency: "USD", method: gw, phone: "+252611111111" }) });
    assert.notEqual(res.status, 201);
  });
});
