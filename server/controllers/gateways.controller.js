import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { findCommission } from "../services/pricing.service.js";
import { audit } from "../utils/audit.js";
import { encryptJson } from "../utils/secrets.js";
import { GATEWAYS } from "../services/payments.service.js";

// Gateways (providers), their operator rates and our credentials: /admin/gateways.
// Everyone can look; super admins change gateways and credentials; finance sets rates.

const toGateway = (p) => ({
  code: p.code,
  name: p.name,
  operator: p.operator,
  country: p.country,
  type: p.type,
  currencies: p.currencies,
  status: p.status,
  testEnabled: p.testEnabled,
  liveEnabled: p.liveEnabled,
  minAmount: p.minAmount,
  maxAmount: p.maxAmount,
  logo: p.logo,
  sort: p.sort,
  connector: p.connector,
  imarapayFeeEnabled: p.imarapayFeeEnabled,
  notes: p.notes,
});

const toCommission = (c) => ({
  id: c.id,
  currency: c.currency,
  percentBps: c.percentBps,
  fixedAmount: c.fixedAmount,
  minAmount: c.minAmount,
  maxAmount: c.maxAmount,
  validFrom: c.validFrom,
  note: c.note,
  createdAt: c.createdAt,
  createdByName: c.creator?.fullName ?? null,
});

// What the panel shows for our account in one mode. Secrets themselves are never sent.
const toAccount = (mode, a) => ({
  mode,
  merchantCode: a?.merchantCode ?? null,
  credentialKeys: a?.credentialKeys ?? [],
  hasCredentials: Boolean(a?.credentialsEnc),
  updatedAt: a?.updatedAt ?? null,
  updatedByName: a?.editor?.fullName ?? null,
});

const findGateway = async (req, res) => {
  const provider = await prisma.provider.findUnique({ where: { code: req.params.code } });

  if (!provider) {
    res.status(404);
    throw new Error("Gateway not found");
  }

  return provider;
};

// GET /admin/gateways/connectors — the gateways ImaraPay can talk to, and what each needs.
export const getConnectors = (req, res) => {
  const base = process.env.API_PUBLIC_URL || `${req.protocol}://${req.get("host")}`;
  res.status(200).json({ data: Object.values(GATEWAYS).map((c) => ({ code: c.code, name: c.name, testOnly: Boolean(c.testOnly), credentialFields: c.credentialFields, docs: c.docs ?? null, callbackUrl: c.testOnly ? null : `${base}/callbacks/${c.code}` })) });
};

// GET /admin/gateways — every provider with its current rate.
const since30d = () => new Date(Date.now() - 30 * 86400000);

export const getGateways = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  const counts = await prisma.transaction.groupBy({
    by: ["method", "status"],
    where: { mode, createdAt: { gte: since30d() }, status: { in: ["succeeded", "failed", "expired", "refunded", "partially_refunded"] } },
    _count: { _all: true },
  });
  const statsFor = (code) => {
    const rows = counts.filter((c) => c.method === code);
    const total = rows.reduce((n, r) => n + r._count._all, 0);
    const failed = rows.filter((r) => r.status === "failed" || r.status === "expired").reduce((n, r) => n + r._count._all, 0);
    return { txn30d: total - failed, successRate30d: total ? (total - failed) / total : null };
  };

  const providers = await prisma.provider.findMany({
    include: { accounts: { select: { mode: true, credentialsEnc: true } } },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

  const data = await Promise.all(
    providers.map(async ({ accounts, ...p }) => {
      const rate = await findCommission({ providerCode: p.code, currency: null });
      return {
        ...toGateway(p),
        commission: rate ? { percentBps: rate.percentBps, fixedAmount: rate.fixedAmount, since: rate.validFrom } : null,
        configuredModes: accounts.filter((a) => a.credentialsEnc).map((a) => a.mode),
        ...statsFor(p.code),
      };
    }),
  );

  res.status(200).json({ data });
});

// GET /admin/gateways/:code — the provider, its rate history and our accounts.
export const getGateway = asyncHandler(async (req, res) => {
  const provider = await prisma.provider.findUnique({
    where: { code: req.params.code },
    include: {
      commissions: { include: { creator: { select: { fullName: true } } }, orderBy: { validFrom: "desc" } },
      accounts: { include: { editor: { select: { fullName: true } } } },
    },
  });

  if (!provider) {
    res.status(404);
    throw new Error("Gateway not found");
  }

  const { commissions, accounts, ...p } = provider;

  // Successful payments in the last 30 days, per currency: volume, our fees, operator cost, profit.
  const mode = req.query.mode === "test" ? "test" : "live";
  const sums = await prisma.transaction.groupBy({
    by: ["currency"],
    where: { method: p.code, mode, status: { in: ["succeeded", "partially_refunded", "refunded"] }, createdAt: { gte: since30d() } },
    _count: { _all: true },
    _sum: { amount: true, feeAmount: true, providerCost: true },
  });
  const stats30d = sums.map((s) => ({
    currency: s.currency,
    payments: s._count._all,
    volume: Number(s._sum.amount ?? 0),
    fees: Number(s._sum.feeAmount ?? 0),
    cost: Number(s._sum.providerCost ?? 0),
    profit: Number(s._sum.feeAmount ?? 0) - Number(s._sum.providerCost ?? 0),
  }));

  // ImaraPay's default commission for this gateway (admin → Pricing).
  const rule = await prisma.feeRule.findFirst({ where: { method: p.code, merchantId: null, currency: null } });
  const imarapayCommission = rule ? { id: rule.id, percentBps: rule.percentBps, fixedAmount: rule.fixedAmount, minFee: rule.minFee, maxFee: rule.maxFee } : null;

  res.status(200).json({
    provider: toGateway(p),
    imarapayCommission,
    commissions: commissions.map(toCommission),
    accounts: ["test", "live"].map((mode) => toAccount(mode, accounts.find((a) => a.mode === mode))),
    stats30d,
  });
});

// POST /admin/gateways — starts disabled, with its first operator rate and default price.
export const createGateway = asyncHandler(async (req, res) => {
  const { commissionBps, feeBps, ...fields } = req.body;

  if (await prisma.provider.findUnique({ where: { code: fields.code } })) {
    res.status(400);
    throw new Error("A gateway with this code already exists");
  }

  const last = await prisma.provider.findFirst({ orderBy: { sort: "desc" }, select: { sort: true } });

  await prisma.$transaction([
    prisma.provider.create({
      data: { ...fields, status: "disabled", testEnabled: false, liveEnabled: false, sort: (last?.sort ?? 0) + 1 },
    }),
    prisma.providerCommission.create({
      data: { providerCode: fields.code, percentBps: commissionBps, createdBy: req.user.id, note: "Starting rate" },
    }),
    prisma.feeRule.create({
      data: { method: fields.code, percentBps: feeBps, note: "Starting price" },
    }),
  ]);

  await audit(req, { action: "gateway.created", target: fields.code, details: { name: fields.name } });

  res.status(201).json({ code: fields.code });
});

// PATCH /admin/gateways/:code/details — name, operator, country, type, logo.
export const updateGatewayDetails = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);

  const updated = await prisma.provider.update({ where: { code: provider.code }, data: req.body });
  await audit(req, { action: "gateway.edited", target: provider.code, details: { fields: Object.keys(req.body) } });

  res.status(200).json(toGateway(updated));
});

// PATCH /admin/gateways/:code — status, test/live switches, currencies, min/max.
// Live mode needs live credentials first.
export const updateGateway = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);
  const data = { ...req.body };

  if (data.liveEnabled === true) {
    const live = await prisma.providerAccount.findUnique({ where: { providerCode_mode: { providerCode: provider.code, mode: "live" } } });
    if (!live?.credentialsEnc) {
      res.status(400);
      throw new Error("Add live credentials before switching on live mode");
    }
  }

  const min = data.minAmount ?? Number(provider.minAmount);
  const max = data.maxAmount === undefined ? (provider.maxAmount === null ? null : Number(provider.maxAmount)) : data.maxAmount;
  if (max !== null && max < min) {
    res.status(400);
    throw new Error("The maximum must be at least the minimum");
  }

  const updated = await prisma.provider.update({ where: { code: provider.code }, data });
  await audit(req, { action: "gateway.updated", target: provider.code, details: req.body });

  res.status(200).json(toGateway(updated));
});

// DELETE /admin/gateways/:code — with its rates, prices and credentials.
// A gateway that took payments can't be deleted (their history must stay): disable it instead.
export const deleteGateway = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);

  if (await prisma.transaction.count({ where: { method: provider.code } })) {
    res.status(400);
    throw new Error("This gateway has taken payments, so it can't be deleted. Set it to Disabled instead.");
  }

  await prisma.provider.delete({ where: { code: provider.code } });
  await audit(req, { action: "gateway.deleted", target: provider.code, details: { name: provider.name } });

  res.status(200).json({ message: "Gateway deleted" });
});

// POST /admin/gateways/:code/commissions — a new rate. Rates are never edited.
export const createCommission = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);
  const { currency, validFrom, ...rate } = req.body;

  if (currency && !provider.currencies.includes(currency)) {
    res.status(400);
    throw new Error(`${provider.name} doesn't take ${currency}`);
  }

  const created = await prisma.providerCommission.create({
    data: { ...rate, providerCode: provider.code, currency: currency ?? null, validFrom: validFrom ?? new Date(), createdBy: req.user.id },
    include: { creator: { select: { fullName: true } } },
  });

  await audit(req, { action: "gateway.commission_added", target: provider.code, details: { percentBps: rate.percentBps, currency, validFrom: created.validFrom } });

  res.status(201).json(toCommission(created));
});

// DELETE /admin/gateways/:code/commissions/:id — only a rate that hasn't started yet.
export const deleteCommission = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);
  const rate = await prisma.providerCommission.findFirst({ where: { id: req.params.id, providerCode: provider.code } });

  if (!rate) {
    res.status(404);
    throw new Error("Rate not found");
  }

  if (rate.validFrom <= new Date()) {
    res.status(400);
    throw new Error("Only a rate that hasn't started yet can be deleted. Add a new rate instead.");
  }

  await prisma.providerCommission.delete({ where: { id: rate.id } });
  await audit(req, { action: "gateway.commission_deleted", target: provider.code, details: { percentBps: rate.percentBps } });

  res.status(200).json({ message: "Scheduled rate deleted" });
});

// PUT /admin/gateways/:code/accounts/:mode — our merchant number and secrets for one mode.
// Without `credentials` the stored secrets stay; with {} they're removed.
export const saveAccount = asyncHandler(async (req, res) => {
  const provider = await findGateway(req, res);
  const { mode } = req.params;

  if (mode !== "test" && mode !== "live") {
    res.status(400);
    throw new Error("Mode must be test or live");
  }

  const { merchantCode, credentials } = req.body;
  const secrets =
    credentials === undefined
      ? {}
      : Object.keys(credentials).length
        ? { credentialsEnc: encryptJson(credentials), credentialKeys: Object.keys(credentials) }
        : { credentialsEnc: null, credentialKeys: [] };

  await prisma.providerAccount.upsert({
    where: { providerCode_mode: { providerCode: provider.code, mode } },
    create: { providerCode: provider.code, mode, merchantCode, updatedBy: req.user.id, ...secrets },
    update: { merchantCode, updatedBy: req.user.id, ...secrets },
  });

  // Live payments can't run without live secrets.
  if (mode === "live" && secrets.credentialsEnc === null && provider.liveEnabled) {
    await prisma.provider.update({ where: { code: provider.code }, data: { liveEnabled: false } });
  }

  await audit(req, { action: "gateway.credentials_updated", target: provider.code, details: { mode, keys: secrets.credentialKeys ?? "unchanged" } });

  res.status(200).json({ message: "Saved" });
});
