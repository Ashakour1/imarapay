// Hosted checkout: the business creates a page with the API (/v1/checkout/sessions),
// the customer pays on it (/checkout/:id), the business reads the result.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { client, cleanup, disconnect, gatewayCode, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";

let server;
let gw; // a test gateway for USD
let other; // a second one, to check the business's choice of methods
let cardGw; // a card gateway
let admin; // ImaraPay staff

before(async () => {
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
  gw = gatewayCode();
  other = gatewayCode();
  cardGw = gatewayCode();
  for (const code of [gw, other, cardGw]) {
    const type = code === cardGw ? "card" : "mobile_money";
    await admin.post("/admin/gateways", { code, name: `Wallet ${code}`, operator: "Test Telecom", country: "SO", type, currencies: ["USD"], commissionBps: 100, feeBps: 250 });
    await admin.patch(`/admin/gateways/${code}`, { status: "active", testEnabled: true });
  }
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

// A business with a test key, and v1() to call the API with it.
const business = async () => {
  const b = await signedUpBusiness(server.base);
  const { body: key } = await b.api.post("/panel/api-keys", { name: "Tests", mode: "test" });
  const v1 = async (method, path, body, headers = {}) => {
    const res = await fetch(`${server.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key.secret}`, "content-type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  return { ...b, v1 };
};

const customer = () => client(server.base); // the shopper's browser: no sign-in
const create = (b, body = {}) => b.v1("POST", "/v1/checkout/sessions", { amount: 25, currency: "USD", description: "Order #1042", ...body });

// What the customer types on the page.
const billing = { name: "Amina Yusuf", email: "Amina@Example.com", address: "12 Market Street", city: "Nairobi", country: "Kenya" };
const payWith = (method, phone) => ({ method, phone, ...billing });

// The sandbox answers a few seconds after the prompt: move the clock instead of waiting.
const answerNow = (sessionId) => prisma.transaction.updateMany({ where: { checkoutSessionId: sessionId }, data: { createdAt: new Date(Date.now() - 10000) } });

describe("Hosted checkout", () => {
  test("the API creates a page; the page shows only what the customer needs", async () => {
    const b = await business();
    const res = await create(b, { reference: "ORD-1042", metadata: { cart: "abc" }, successUrl: "https://shop.example/thanks" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.id, /^cs_/);
    assert.equal(res.body.status, "open");
    assert.equal(res.body.amount, 25);
    assert.ok(res.body.url.endsWith(`/c/${res.body.id}`));

    const page = await customer().get(`/checkout/${res.body.id}`);
    assert.equal(page.status, 200);
    assert.equal(page.body.amount, 2500);
    assert.equal(page.body.description, "Order #1042");
    assert.equal(page.body.business, b.merchant.tradingName || b.merchant.legalName);
    assert.ok(page.body.methods.some((m) => m.code === gw));
    assert.equal(page.body.metadata, undefined, "metadata stays private");
    assert.equal(page.body.reference, undefined);
  });

  test("the product, its quantity and the terms show on the page; amount must split into the unit price", async () => {
    const b = await business();
    const product = { name: "Wireless earbuds", description: "30-hour battery", image: "https://shop.example/earbuds.jpg", quantity: 2 };
    const res = await create(b, { amount: 48, product, termsUrl: "https://shop.example/terms" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual(res.body.product, product);

    const page = await customer().get(`/checkout/${res.body.id}`);
    assert.deepEqual(page.body.product, product);
    assert.equal(page.body.termsUrl, "https://shop.example/terms");

    assert.equal((await create(b, { product: { name: "Earbuds" } })).body.product.quantity, 1, "quantity defaults to 1");
    assert.equal((await create(b, { amount: 25, product: { quantity: 3 } })).status, 400, "$25 doesn't split into 3");
    assert.equal((await create(b, { product: { quantity: 0 } })).status, 400);
    assert.equal((await create(b, { product: { image: "http://shop.example/a.jpg" } })).status, 400, "images must be https");
  });

  test("with terms, the customer must agree before paying, and when they agreed is kept", async () => {
    const b = await business();
    const { body: cs } = await create(b, { terms: "Non-refundable. All sales are final." });
    assert.equal(cs.terms, "Non-refundable. All sales are final.");
    assert.equal((await customer().get(`/checkout/${cs.id}`)).body.terms, "Non-refundable. All sales are final.");
    assert.equal((await create(b, { terms: "   " })).status, 400, "empty terms");
    const shopper = customer();

    const refused = await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    assert.equal(refused.status, 400);
    assert.equal(refused.body.code, "terms_required");
    assert.match(refused.body.message, /terms/);

    const paid = await shopper.post(`/checkout/${cs.id}/pay`, { ...payWith(gw, "+252 61 555 1234"), acceptTerms: true });
    assert.equal(paid.status, 201, JSON.stringify(paid.body));
    const api = await b.v1("GET", `/v1/checkout/sessions/${cs.id}`);
    assert.ok(Date.parse(api.body.billing.termsAcceptedAt), "the time they agreed");
  });

  test("the customer pays; the page closes and the API shows the payment", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    const shopper = customer();

    const paid = await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    assert.equal(paid.status, 201, JSON.stringify(paid.body));
    assert.equal(paid.body.status, "pending");
    assert.equal((await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"))).status, 409, "one prompt at a time");

    await answerNow(cs.id);
    const page = await shopper.get(`/checkout/${cs.id}`);
    assert.equal(page.body.status, "paid");
    assert.equal(page.body.payment.status, "succeeded");
    assert.deepEqual(page.body.methods, []);

    const api = await b.v1("GET", `/v1/checkout/sessions/${cs.id}`);
    assert.equal(api.body.status, "paid");
    assert.equal(api.body.payment.status, "succeeded");
    assert.equal(api.body.payment.amount, 25);
    assert.equal(api.body.payment.source, "checkout");
    assert.ok(api.body.paidAt);

    // The billing details: on the page (for the receipt), in the API, and on the customer's profile.
    const saved = { ...billing, email: "amina@example.com" };
    assert.deepEqual(page.body.billing, saved);
    assert.deepEqual(api.body.billing, saved);
    const profile = await prisma.customer.findFirst({ where: { transactions: { some: { checkoutSessionId: cs.id } } } });
    assert.equal(profile.name, "Amina Yusuf");
    assert.equal(profile.email, "amina@example.com");

    const again = await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    assert.equal(again.status, 409);
    assert.match(again.body.message, /already been paid/);
  });

  test("after a failed try the customer can try again", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    const shopper = customer();

    await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 0001")); // not enough money
    await answerNow(cs.id);
    const page = await shopper.get(`/checkout/${cs.id}`);
    assert.equal(page.body.status, "open");
    assert.equal(page.body.payment.status, "failed");
    assert.match(page.body.payment.failure, /enough money/);

    assert.equal((await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"))).status, 201);
  });

  test("only the methods the business picked", async () => {
    const b = await business();
    assert.equal((await create(b, { methods: ["no_such_wallet"] })).status, 400);

    const { body: cs } = await create(b, { methods: [gw] });
    const page = await customer().get(`/checkout/${cs.id}`);
    assert.deepEqual(page.body.methods.map((m) => m.code), [gw]);
    assert.equal((await customer().post(`/checkout/${cs.id}/pay`, payWith(other, "+252 61 555 1234"))).status, 400);
  });

  test("pays by card: checks the card, keeps only brand and last 4", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    const shopper = customer();
    const card = { number: "4242 4242 4242 4242", expiry: "12/40", cvc: "123" };

    assert.equal((await shopper.post(`/checkout/${cs.id}/pay`, payWith(cardGw, "+252 61 555 1234"))).status, 400, "card details needed");
    assert.equal((await shopper.post(`/checkout/${cs.id}/pay`, { ...payWith(cardGw, "+252 61 555 1234"), card: { ...card, number: "4242 4242 4242 4241" } })).status, 400, "bad number");
    assert.equal((await shopper.post(`/checkout/${cs.id}/pay`, { ...payWith(cardGw, "+252 61 555 1234"), card: { ...card, expiry: "01/20" } })).status, 400, "expired");

    const paid = await shopper.post(`/checkout/${cs.id}/pay`, { ...payWith(cardGw, "+252 61 555 1234"), card });
    assert.equal(paid.status, 201, JSON.stringify(paid.body));
    await answerNow(cs.id);
    const page = await shopper.get(`/checkout/${cs.id}`);
    assert.equal(page.body.status, "paid");
    assert.deepEqual(page.body.payment.card, { brand: "Visa", last4: "4242" });

    const row = await prisma.transaction.findFirst({ where: { checkoutSessionId: cs.id } });
    assert.ok(!JSON.stringify(row, (k, v) => (typeof v === "bigint" ? String(v) : v)).includes("4242424242424242"), "the full number is never saved");
  });

  test("a declined card can try again", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    const shopper = customer();
    await shopper.post(`/checkout/${cs.id}/pay`, { ...payWith(cardGw, "+252 61 555 1234"), card: { number: "4000000000010001", expiry: "12/40", cvc: "123" } });
    await answerNow(cs.id);
    const page = await shopper.get(`/checkout/${cs.id}`);
    assert.equal(page.body.payment.status, "failed");
    assert.equal(page.body.payment.failureCode, "insufficient_funds");
  });

  test("every try on a page is listed, with a log of what happened (raw gateway calls for staff only)", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    const shopper = customer();
    // Move only the payment still waiting, so the two tries keep their order.
    const answer = (secondsAgo) => prisma.transaction.updateMany({ where: { checkoutSessionId: cs.id, status: "pending" }, data: { createdAt: new Date(Date.now() - secondsAgo * 1000) } });

    await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 0001")); // not enough money
    await answer(20);
    assert.equal((await shopper.get(`/checkout/${cs.id}`)).body.payment.status, "failed");
    await shopper.post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    await answer(10);
    assert.equal((await shopper.get(`/checkout/${cs.id}`)).body.payment.status, "succeeded");

    const [first, second] = await prisma.transaction.findMany({ where: { checkoutSessionId: cs.id }, orderBy: { createdAt: "asc" } });
    const mine = await b.api.get(`/panel/transactions/${second.id}`);
    assert.deepEqual(mine.body.tries.map((t) => [t.id, t.number, t.status]), [
      [first.id, 1, "failed"],
      [second.id, 2, "succeeded"],
    ]);
    assert.equal(mine.body.tries[0].failure.code, "insufficient_funds");
    assert.deepEqual(mine.body.logs.map((l) => l.event), ["created", "initiate", "status_check", "succeeded"]);
    assert.ok(mine.body.logs.every((l) => l.request === undefined && l.response === undefined), "no raw gateway data for the business");
    assert.ok(mine.body.attempts.every((a) => a.response === undefined));

    const failed = await b.api.get(`/panel/transactions/${first.id}`);
    assert.equal(failed.body.logs.at(-1).event, "failed");
    assert.match(failed.body.logs.at(-1).note, /enough money/);

    const staff = await admin.get(`/admin/transactions/${second.id}`);
    assert.equal(staff.body.tries.length, 2);
    const sent = staff.body.logs.find((l) => l.event === "initiate");
    assert.ok(sent.request && sent.response, "staff see the raw call");
    assert.equal(typeof sent.durationMs, "number");
  });

  test("an expired page can't be paid", async () => {
    const b = await business();
    const { body: cs } = await create(b);
    await prisma.checkoutSession.update({ where: { id: cs.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    assert.equal((await customer().get(`/checkout/${cs.id}`)).body.status, "expired");
    const res = await customer().post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    assert.equal(res.status, 410);
  });

  test("checks the input, and another business can't read the page through the API", async () => {
    const b = await business();
    assert.equal((await create(b, { successUrl: "javascript:alert(1)" })).status, 400);
    assert.equal((await create(b, { amount: 1.005 })).status, 400);
    assert.equal((await customer().get("/checkout/cs_doesnotexist")).status, 404);

    const { body: page } = await create(b);
    const noName = await customer().post(`/checkout/${page.id}/pay`, { method: gw, phone: "+252 61 555 1234" });
    assert.equal(noName.status, 400, "a name is required");
    const badEmail = await customer().post(`/checkout/${page.id}/pay`, { ...payWith(gw, "+252 61 555 1234"), email: "not-an-email" });
    assert.equal(badEmail.status, 400);
    const onlyNeeded = await customer().post(`/checkout/${page.id}/pay`, { method: gw, phone: "+252 61 555 1234", name: "Amina Yusuf", email: "", address: "" });
    assert.equal(onlyNeeded.status, 201, "email and address are optional");

    const { body: cs } = await create(b);
    const stranger = await business();
    assert.equal((await stranger.v1("GET", `/v1/checkout/sessions/${cs.id}`)).status, 404);
  });

  test("a retry with the same Idempotency-Key returns the same page", async () => {
    const b = await business();
    const body = { amount: 10, currency: "USD", description: "Retry" };
    const first = await b.v1("POST", "/v1/checkout/sessions", body, { "idempotency-key": "order-77" });
    const second = await b.v1("POST", "/v1/checkout/sessions", body, { "idempotency-key": "order-77" });
    assert.equal(first.body.id, second.body.id);
  });
});

describe("Integration options", () => {
  const apiPay = (b) => b.v1("POST", "/v1/payments", { amount: 25, currency: "USD", method: gw, phone: "+252 61 555 1234" });
  const give = (b, integrations) => admin.patch(`/admin/merchants/${b.merchant.id}`, { integrations });

  test("a new business has every option, and each payment records which one it came through", async () => {
    const b = await business();
    assert.deepEqual((await b.api.get("/panel/me")).body.merchant.integrations, ["api", "hosted_checkout", "payment_links"]);

    const direct = await apiPay(b);
    assert.equal(direct.status, 201, JSON.stringify(direct.body));
    assert.equal(direct.body.integration, "api");

    const { body: cs } = await create(b);
    await customer().post(`/checkout/${cs.id}/pay`, payWith(gw, "+252 61 555 1234"));
    const page = await b.v1("GET", `/v1/checkout/sessions/${cs.id}`);
    assert.equal(page.body.payment.integration, "hosted_checkout");

    const onlyApi = await b.api.get("/panel/transactions?integration=api");
    assert.deepEqual(onlyApi.body.data.map((t) => t.id), [direct.body.id], "filter by integration");
  });

  test("ImaraPay gives a business only some options; the others are refused", async () => {
    const b = await business();

    assert.equal((await give(b, ["hosted_checkout"])).status, 200);
    const refused = await apiPay(b);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, "integration_not_enabled");
    assert.match(refused.body.message, /API integration isn't one of your integration options/);
    assert.equal((await create(b)).status, 201, "hosted checkout still works");

    await give(b, ["api"]);
    assert.equal((await create(b)).status, 403, "now hosted checkout is refused");
    assert.equal((await apiPay(b)).status, 201);

    const shown = await admin.get(`/admin/merchants/${b.merchant.id}`);
    assert.deepEqual(shown.body.merchant.integrations, ["api"]);
  });

  test("only staff set the options, and at least one known option is needed", async () => {
    const b = await business();
    assert.equal((await give(b, [])).status, 400);
    assert.equal((await give(b, ["bank_transfer"])).status, 400);

    await b.api.patch("/panel/merchant", { integrations: ["api"], tradingName: "Renamed Shop" });
    assert.deepEqual((await b.api.get("/panel/me")).body.merchant.integrations, ["api", "hosted_checkout", "payment_links"], "the business can't change its own");
  });
});
