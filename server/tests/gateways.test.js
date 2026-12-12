// Step 4: gateways, operator rates, credentials, pricing, plans and limits.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, disconnect, gatewayCode, prisma, signedInStaff, signedUpBusiness, startServer } from "./helpers.js";
import { commissionFor, effectiveLimits, feeFor, findCommission, findFeeRule, quote } from "../services/pricing.service.js";
import { decryptJson } from "../utils/secrets.js";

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

// A new gateway: operator takes 1%, businesses pay 2.5% by default.
const addGateway = async (overrides = {}) => {
  const code = gatewayCode();
  const res = await admin.post("/admin/gateways", {
    code,
    name: "Test Pay",
    operator: "Test Telecom",
    country: "SO",
    type: "mobile_money",
    currencies: ["USD"],
    commissionBps: 100,
    feeBps: 250,
    ...overrides,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return code;
};

describe("Fee and commission maths", () => {
  test("percent + fixed, kept between min and max", () => {
    const rule = { percentBps: 250, fixedAmount: 10n, minFee: 5n, maxFee: 2000n };
    assert.equal(feeFor(10000, rule), 260); // $100 -> 2.5% = $2.50 + $0.10
    assert.equal(feeFor(100, rule), 13); // $1 -> 3¢ + 10¢
    assert.equal(feeFor(1, { ...rule, fixedAmount: 0n }), 5); // raised to the minimum
    assert.equal(feeFor(10000000, rule), 2000); // capped at the maximum
    assert.equal(commissionFor(10000, { percentBps: 100, fixedAmount: 0n, minAmount: 0n, maxAmount: null }), 100);
  });

  test("a $100 payment: fee = gateway $1.00 + ImaraPay $2.60, business gets $96.40", async () => {
    const code = await addGateway();
    await prisma.feeRule.updateMany({ where: { method: code }, data: { fixedAmount: 10n } });

    const q = await quote({ merchantId: null, method: code, currency: "USD", amount: 10000 });

    assert.deepEqual({ fee: q.fee, net: q.net, gatewayFee: q.gatewayFee, imarapayFee: q.imarapayFee }, { fee: 360, net: 9640, gatewayFee: 100, imarapayFee: 260 });
  });

  test("with the ImaraPay commission switched off, the business pays only the gateway fee", async () => {
    const code = await addGateway();
    assert.equal((await admin.patch(`/admin/gateways/${code}`, { imarapayFeeEnabled: false })).status, 200);
    assert.equal((await admin.get(`/admin/gateways/${code}`)).body.provider.imarapayFeeEnabled, false);

    const q = await quote({ merchantId: null, method: code, currency: "USD", amount: 10000 });
    assert.deepEqual({ fee: q.fee, gatewayFee: q.gatewayFee, imarapayFee: q.imarapayFee }, { fee: 100, gatewayFee: 100, imarapayFee: 0 });

    await admin.patch(`/admin/gateways/${code}`, { imarapayFeeEnabled: true });
    assert.equal((await quote({ merchantId: null, method: code, currency: "USD", amount: 10000 })).imarapayFee, 250);
  });

  test("the most specific price wins", async () => {
    const code = await addGateway({ currencies: ["USD", "SOS"] });
    const { merchant } = await signedUpBusiness(server.base);
    const other = await signedUpBusiness(server.base);

    await admin.post("/admin/pricing", { method: code, currency: "SOS", percentBps: 300 });
    await admin.post("/admin/pricing", { method: code, merchantId: merchant.id, percentBps: 150 });
    await admin.post("/admin/pricing", { method: code, merchantId: merchant.id, currency: "SOS", percentBps: 100 });

    const bps = async (merchantId, currency) => (await findFeeRule({ merchantId, method: code, currency })).percentBps;
    assert.equal(await bps(merchant.id, "SOS"), 100, "this business + this currency");
    assert.equal(await bps(merchant.id, "USD"), 150, "this business, any currency");
    assert.equal(await bps(other.merchant.id, "SOS"), 300, "default + this currency");
    assert.equal(await bps(other.merchant.id, "USD"), 250, "default");
  });

  test("operator rates take over from their start date; a currency rate beats 'all'", async () => {
    const code = await addGateway({ currencies: ["USD", "SOS"] });
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    await admin.post(`/admin/gateways/${code}/commissions`, { percentBps: 50, validFrom: tomorrow });
    await admin.post(`/admin/gateways/${code}/commissions`, { percentBps: 80, currency: "SOS" });

    assert.equal((await findCommission({ providerCode: code, currency: "USD" })).percentBps, 100, "future rate not used yet");
    assert.equal((await findCommission({ providerCode: code, currency: "USD", at: new Date(Date.now() + 2 * 86400000) })).percentBps, 50);
    assert.equal((await findCommission({ providerCode: code, currency: "SOS" })).percentBps, 80);
  });
});

describe("Gateways (/admin/gateways)", () => {
  test("lists gateways with their current rate", async () => {
    const code = await addGateway();
    const res = await admin.get("/admin/gateways");

    const g = res.body.data.find((x) => x.code === code);
    assert.equal(g.commission.percentBps, 100);
    assert.equal(g.status, "disabled", "new gateways start disabled");
    assert.deepEqual(g.configuredModes, []);
  });

  test("the detail shows rates, accounts for both modes and no secrets", async () => {
    const code = await addGateway();
    const res = await admin.get(`/admin/gateways/${code}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.provider.code, code);
    assert.equal(res.body.commissions.length, 1);
    assert.deepEqual(res.body.accounts.map((a) => a.mode), ["test", "live"]);
  });

  test("a bad or duplicate code is refused", async () => {
    const code = await addGateway();
    assert.equal((await admin.post("/admin/gateways", { code, name: "Again", operator: "X X", country: "SO", type: "card", currencies: ["USD"] })).status, 400);
    assert.equal((await admin.post("/admin/gateways", { code: "Bad Code!", name: "Bad", operator: "X X", country: "SO", type: "card", currencies: ["USD"] })).status, 400);
  });

  test("switches, status and payment size", async () => {
    const code = await addGateway();

    const res = await admin.patch(`/admin/gateways/${code}`, { status: "active", testEnabled: true, minAmount: 50, maxAmount: 100000 });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "active");
    assert.equal(res.body.minAmount, 50);

    assert.equal((await admin.patch(`/admin/gateways/${code}`, { minAmount: 500, maxAmount: 100 })).status, 400, "max below min");
  });

  test("live mode needs live credentials", async () => {
    const code = await addGateway();
    assert.equal((await admin.patch(`/admin/gateways/${code}`, { liveEnabled: true })).status, 400);

    await admin.put(`/admin/gateways/${code}/accounts/live`, { merchantCode: "600123", credentials: { api_key: "live-secret-123" } });
    assert.equal((await admin.patch(`/admin/gateways/${code}`, { liveEnabled: true })).status, 200);
  });

  test("credentials are stored encrypted and never sent back", async () => {
    const code = await addGateway();

    const res = await admin.put(`/admin/gateways/${code}/accounts/test`, { merchantCode: "500999", credentials: { api_key: "very-secret-value", api_user: "imara" } });
    assert.equal(res.status, 200);

    const row = await prisma.providerAccount.findUnique({ where: { providerCode_mode: { providerCode: code, mode: "test" } } });
    assert.ok(!row.credentialsEnc.includes("very-secret-value"), "not stored as plain text");
    assert.deepEqual(decryptJson(row.credentialsEnc), { api_key: "very-secret-value", api_user: "imara" });

    const detail = await admin.get(`/admin/gateways/${code}`);
    const test = detail.body.accounts.find((a) => a.mode === "test");
    assert.deepEqual(test.credentialKeys, ["api_key", "api_user"]);
    assert.equal(test.hasCredentials, true);
    assert.ok(!JSON.stringify(detail.body).includes("very-secret-value"));
  });

  test("saving without credentials keeps them; {} removes them and turns live off", async () => {
    const code = await addGateway();
    await admin.put(`/admin/gateways/${code}/accounts/live`, { merchantCode: "1", credentials: { api_key: "k" } });
    await admin.patch(`/admin/gateways/${code}`, { liveEnabled: true });

    await admin.put(`/admin/gateways/${code}/accounts/live`, { merchantCode: "2" });
    assert.equal((await admin.get(`/admin/gateways/${code}`)).body.accounts[1].hasCredentials, true, "kept");

    await admin.put(`/admin/gateways/${code}/accounts/live`, { merchantCode: null, credentials: {} });
    const after = (await admin.get(`/admin/gateways/${code}`)).body;
    assert.equal(after.accounts[1].hasCredentials, false);
    assert.equal(after.provider.liveEnabled, false, "live switched off");
  });

  test("only a rate that hasn't started can be deleted", async () => {
    const code = await addGateway();
    const { body: future } = await admin.post(`/admin/gateways/${code}/commissions`, { percentBps: 70, validFrom: new Date(Date.now() + 86400000).toISOString() });
    const current = (await admin.get(`/admin/gateways/${code}`)).body.commissions.find((c) => c.percentBps === 100);

    assert.equal((await admin.delete(`/admin/gateways/${code}/commissions/${current.id}`)).status, 400);
    assert.equal((await admin.delete(`/admin/gateways/${code}/commissions/${future.id}`)).status, 200);
  });

  test("a rate in a currency the gateway doesn't take is refused", async () => {
    const code = await addGateway();
    assert.equal((await admin.post(`/admin/gateways/${code}/commissions`, { percentBps: 100, currency: "KES" })).status, 400);
  });

  test("who can do what: finance sets rates, only super admins change gateways", async () => {
    const code = await addGateway();
    const finance = await signedInStaff(server.base, "finance");
    const support = await signedInStaff(server.base, "support");

    assert.equal((await support.get("/admin/gateways")).status, 200);
    assert.equal((await finance.post(`/admin/gateways/${code}/commissions`, { percentBps: 120 })).status, 201);
    assert.equal((await finance.patch(`/admin/gateways/${code}`, { status: "active" })).status, 403);
    assert.equal((await finance.put(`/admin/gateways/${code}/accounts/test`, { merchantCode: "x" })).status, 403);
    assert.equal((await support.post(`/admin/gateways/${code}/commissions`, { percentBps: 120 })).status, 403);
  });

  test("deleting a gateway removes its rates and prices", async () => {
    const code = await addGateway();
    assert.equal((await admin.delete(`/admin/gateways/${code}`)).status, 200);
    assert.equal(await prisma.feeRule.count({ where: { method: code } }), 0);
    assert.equal(await prisma.providerCommission.count({ where: { providerCode: code } }), 0);
  });
});

describe("Pricing (/admin/pricing)", () => {
  test("lists prices with the operator's rate beside them", async () => {
    const code = await addGateway();
    const res = await admin.get("/admin/pricing");

    const rule = res.body.data.find((r) => r.method === code);
    assert.equal(rule.percentBps, 250);
    assert.equal(rule.commissionBps, 100);
    assert.equal(rule.merchantId, null);
  });

  test("adds, edits and deletes a custom price", async () => {
    const code = await addGateway();
    const { merchant } = await signedUpBusiness(server.base);

    const created = await admin.post("/admin/pricing", { method: code, merchantId: merchant.id, percentBps: 180, note: "Volume deal" });
    assert.equal(created.status, 201);
    assert.equal(created.body.merchantName, "Test Shop Ltd");

    const edited = await admin.patch(`/admin/pricing/${created.body.id}`, { percentBps: 160, maxFee: 1000 });
    assert.equal(edited.body.percentBps, 160);

    assert.equal((await admin.delete(`/admin/pricing/${created.body.id}`)).status, 200);
  });

  test("the same price can't be added twice, and a default price can't be deleted", async () => {
    const code = await addGateway();
    assert.equal((await admin.post("/admin/pricing", { method: code, percentBps: 300 })).status, 400, "default already exists");

    const def = (await admin.get("/admin/pricing")).body.data.find((r) => r.method === code && !r.merchantId && !r.currency);
    assert.equal((await admin.delete(`/admin/pricing/${def.id}`)).status, 400);
  });

  test("the maximum fee must be at least the minimum", async () => {
    const code = await addGateway();
    const res = await admin.post("/admin/pricing", { method: code, currency: "USD", percentBps: 100, minFee: 500, maxFee: 100 });
    assert.equal(res.status, 400);
  });

  test("the quote endpoint shows the breakdown", async () => {
    const code = await addGateway();
    const res = await admin.get(`/admin/pricing/quote?method=${code}&currency=USD&amount=10000`);
    assert.equal(res.body.fee, 350); // gateway 1% + ImaraPay 2.5%
    assert.equal(res.body.gatewayFee, 100);
    assert.equal(res.body.imarapayFee, 250);
  });

  test("compliance can't change prices", async () => {
    const code = await addGateway();
    const compliance = await signedInStaff(server.base, "compliance");
    assert.equal((await compliance.post("/admin/pricing", { method: code, currency: "USD", percentBps: 100 })).status, 403);
  });
});

describe("Plans and limits", () => {
  test("lists plans; a business starts on Starter and staff can move it", async () => {
    const tiers = (await admin.get("/admin/tiers")).body.data.map((t) => t.code);
    assert.deepEqual(tiers, ["starter", "business", "enterprise"]);

    const { api, merchant } = await signedUpBusiness(server.base);
    assert.equal((await admin.get(`/admin/merchants/${merchant.id}`)).body.merchant.tierCode, "starter");
    assert.equal((await api.get("/panel/me")).body.merchant.tierName, "Starter");

    const moved = await admin.patch(`/admin/merchants/${merchant.id}`, { tierCode: "business" });
    assert.equal(moved.body.tierName, "Business");
    assert.equal((await admin.patch(`/admin/merchants/${merchant.id}`, { tierCode: "platinum" })).status, 400);
  });

  test("the business can't change its own plan", async () => {
    const { api } = await signedUpBusiness(server.base);
    await api.patch("/panel/merchant", { tradingName: "Shop", tierCode: "enterprise" });
    assert.equal((await api.get("/panel/me")).body.merchant.tierName, "Starter");
  });

  test("sets, changes and removes a limit", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const path = `/admin/merchants/${merchant.id}/limits`;

    const set = await admin.put(path, { currency: "USD", maxPerTransaction: 50000, maxDailyVolume: 1000000, maxDailyCount: null, note: "New business" });
    assert.equal(set.status, 200);
    assert.equal(set.body.updatedByName, "Test Staff");

    await admin.put(path, { currency: "USD", maxPerTransaction: 70000, maxDailyVolume: null, maxDailyCount: 300 });
    const list = (await admin.get(path)).body;
    assert.equal(list.data.length, 1);
    assert.equal(list.data[0].maxPerTransaction, 70000);
    assert.equal(list.data[0].maxDailyCount, 300);
    assert.equal(list.tier.code, "starter");

    assert.equal((await admin.delete(`${path}/USD`)).status, 200);
    assert.equal((await admin.get(path)).body.data.length, 0);
  });

  test("a limit with nothing set is refused", async () => {
    const { merchant } = await signedUpBusiness(server.base);
    const res = await admin.put(`/admin/merchants/${merchant.id}/limits`, { currency: "USD", maxPerTransaction: null, maxDailyVolume: null, maxDailyCount: null });
    assert.equal(res.status, 400);
  });

  test("the business's own limit beats its plan", async () => {
    const { merchant } = await signedUpBusiness(server.base);

    const fromTier = await effectiveLimits({ merchantId: merchant.id, currency: "USD" });
    assert.equal(fromTier.source, "tier");
    assert.equal(Number(fromTier.maxPerTransaction), 100000, "Starter: $1,000");

    await admin.put(`/admin/merchants/${merchant.id}/limits`, { currency: "USD", maxPerTransaction: 25000, maxDailyVolume: null, maxDailyCount: null });
    const own = await effectiveLimits({ merchantId: merchant.id, currency: "USD" });
    assert.equal(own.source, "merchant");
    assert.equal(Number(own.maxPerTransaction), 25000);
  });

  test("support can see limits but not set them", async () => {
    const support = await signedInStaff(server.base, "support");
    const { merchant } = await signedUpBusiness(server.base);

    assert.equal((await support.get(`/admin/merchants/${merchant.id}/limits`)).status, 200);
    assert.equal((await support.put(`/admin/merchants/${merchant.id}/limits`, { currency: "USD", maxPerTransaction: 100, maxDailyVolume: null, maxDailyCount: null })).status, 403);
  });
});
