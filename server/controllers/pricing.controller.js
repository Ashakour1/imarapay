import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { effectiveLimits, findCommission, quote } from "../services/pricing.service.js";
import { audit } from "../utils/audit.js";

// Pricing (fee rules), plans (tiers) and merchant limits.

const toRule = (r, commissionBps = null) => ({
  id: r.id,
  merchantId: r.merchantId,
  merchantName: r.merchant ? r.merchant.tradingName || r.merchant.legalName : null,
  method: r.method,
  methodName: r.provider?.name ?? null,
  currency: r.currency,
  percentBps: r.percentBps,
  fixedAmount: r.fixedAmount,
  minFee: r.minFee,
  maxFee: r.maxFee,
  note: r.note,
  commissionBps, // what the operator takes, to show our margin
  updatedAt: r.updatedAt,
});

// ─────────── Pricing: /admin/pricing ───────────

// GET /admin/pricing — every rule, defaults first.
export const getFeeRules = asyncHandler(async (req, res) => {
  const rules = await prisma.feeRule.findMany({
    include: { merchant: { select: { legalName: true, tradingName: true } }, provider: { select: { name: true, sort: true } } },
  });

  rules.sort((a, b) => (a.merchantId ? 1 : 0) - (b.merchantId ? 1 : 0) || a.provider.sort - b.provider.sort || (a.currency ?? "").localeCompare(b.currency ?? ""));

  const data = await Promise.all(
    rules.map(async (r) => {
      const rate = await findCommission({ providerCode: r.method, currency: r.currency });
      return toRule(r, rate?.percentBps ?? null);
    }),
  );

  res.status(200).json({ data });
});

// POST /admin/pricing — one price per business (or default) + gateway + currency.
export const createFeeRule = asyncHandler(async (req, res) => {
  const { merchantId = null, method, currency = null, ...fee } = req.body;

  const provider = await prisma.provider.findUnique({ where: { code: method } });
  if (!provider) {
    res.status(400);
    throw new Error("Choose a gateway");
  }
  if (currency && !provider.currencies.includes(currency)) {
    res.status(400);
    throw new Error(`${provider.name} doesn't take ${currency}`);
  }
  if (merchantId && !(await prisma.merchant.findUnique({ where: { id: merchantId } }))) {
    res.status(400);
    throw new Error("Merchant not found");
  }

  const exists = await prisma.feeRule.findFirst({ where: { merchantId, method, currency } });
  if (exists) {
    res.status(400);
    throw new Error("A price for this merchant, gateway and currency already exists. Edit it instead.");
  }

  const rule = await prisma.feeRule.create({
    data: { merchantId, method, currency, ...fee },
    include: { merchant: { select: { legalName: true, tradingName: true } }, provider: { select: { name: true } } },
  });

  await audit(req, { action: "pricing.created", merchantId, target: rule.id, details: { method, currency, percentBps: fee.percentBps } });

  res.status(201).json(toRule(rule));
});

const findRule = async (req, res) => {
  const rule = await prisma.feeRule.findUnique({ where: { id: req.params.id } });

  if (!rule) {
    res.status(404);
    throw new Error("Price not found");
  }

  return rule;
};

// GET /admin/pricing/:id
export const getFeeRule = asyncHandler(async (req, res) => {
  const rule = await prisma.feeRule.findUnique({
    where: { id: req.params.id },
    include: { merchant: { select: { legalName: true, tradingName: true } }, provider: { select: { name: true, currencies: true } } },
  });

  if (!rule) {
    res.status(404);
    throw new Error("Price not found");
  }

  const rate = await findCommission({ providerCode: rule.method, currency: rule.currency });
  res.status(200).json({ ...toRule(rule, rate?.percentBps ?? null), methodCurrencies: rule.provider.currencies });
});

// PATCH /admin/pricing/:id — the rate and limits; who and which gateway stay fixed.
export const updateFeeRule = asyncHandler(async (req, res) => {
  const rule = await findRule(req, res);

  const updated = await prisma.feeRule.update({
    where: { id: rule.id },
    data: req.body,
    include: { merchant: { select: { legalName: true, tradingName: true } }, provider: { select: { name: true } } },
  });

  await audit(req, { action: "pricing.updated", merchantId: rule.merchantId, target: rule.id, details: req.body });

  res.status(200).json(toRule(updated));
});

// DELETE /admin/pricing/:id — the next most specific rule takes over.
// The last default price of a gateway can't be removed: every payment needs a price.
export const deleteFeeRule = asyncHandler(async (req, res) => {
  const rule = await findRule(req, res);

  if (!rule.merchantId && !rule.currency) {
    res.status(400);
    throw new Error("This is the gateway's default price. Change it instead of deleting it.");
  }

  await prisma.feeRule.delete({ where: { id: rule.id } });
  await audit(req, { action: "pricing.deleted", merchantId: rule.merchantId, target: rule.id, details: { method: rule.method, currency: rule.currency } });

  res.status(200).json({ message: "Price deleted" });
});

// GET /admin/pricing/quote?merchantId=&method=&currency=&amount= — try the rules on an amount.
export const getQuote = asyncHandler(async (req, res) => {
  const { merchantId, method, currency } = req.query;
  const amount = Number(req.query.amount);

  if (!method || !currency || !Number.isInteger(amount) || amount <= 0) {
    res.status(400);
    throw new Error("Give a gateway, a currency and an amount in cents");
  }

  res.status(200).json(await quote({ merchantId: merchantId || null, method, currency, amount }));
});

// ─────────── Plans: /admin/tiers ───────────

// GET /admin/tiers
export const getTiers = asyncHandler(async (req, res) => {
  const tiers = await prisma.tier.findMany({ orderBy: { sort: "asc" }, include: { _count: { select: { merchants: true } } } });

  res.status(200).json({
    data: tiers.map(({ _count, ...t }) => ({ ...t, merchants: _count.merchants })),
  });
});

// ─────────── Limits: /admin/merchants/:id/limits ───────────

const findMerchant = async (req, res) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: req.params.id }, include: { tier: true } });

  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }

  return merchant;
};

const toLimit = (l) => ({
  currency: l.currency,
  maxPerTransaction: l.maxPerTransaction,
  maxDailyVolume: l.maxDailyVolume,
  maxDailyCount: l.maxDailyCount,
  note: l.note,
  updatedAt: l.updatedAt,
  updatedByName: l.editor?.fullName ?? null,
  usedToday: { volume: 0, count: 0 }, // counted from transactions once they exist (step 5)
});

// GET /admin/merchants/:id/limits — this business's own caps, plus its plan's defaults.
export const getLimits = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);

  const limits = await prisma.merchantLimit.findMany({
    where: { merchantId: merchant.id },
    include: { editor: { select: { fullName: true } } },
    orderBy: { currency: "asc" },
  });

  res.status(200).json({
    data: limits.map(toLimit),
    tier: {
      code: merchant.tier.code,
      name: merchant.tier.name,
      maxPerTransaction: merchant.tier.maxPerTransaction,
      maxMonthlyVolume: merchant.tier.maxMonthlyVolume,
    },
  });
});

// PUT /admin/merchants/:id/limits — set or change one currency's caps.
export const saveLimit = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const { currency, ...caps } = req.body;

  const limit = await prisma.merchantLimit.upsert({
    where: { merchantId_currency: { merchantId: merchant.id, currency } },
    create: { merchantId: merchant.id, currency, ...caps, updatedBy: req.user.id },
    update: { ...caps, updatedBy: req.user.id },
    include: { editor: { select: { fullName: true } } },
  });

  await audit(req, { action: "merchant_limit.set", merchantId: merchant.id, target: currency, details: { ...caps } });

  res.status(200).json(toLimit(limit));
});

// DELETE /admin/merchants/:id/limits/:currency — back to the plan's defaults.
export const deleteLimit = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const currency = String(req.params.currency).toUpperCase();

  const removed = await prisma.merchantLimit.deleteMany({ where: { merchantId: merchant.id, currency } });

  if (!removed.count) {
    res.status(404);
    throw new Error("No limit for this currency");
  }

  await audit(req, { action: "merchant_limit.removed", merchantId: merchant.id, target: currency });

  res.status(200).json({ message: "Limit removed" });
});

// GET /admin/merchants/:id/limits/effective?currency=USD — what actually applies.
export const getEffectiveLimits = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  res.status(200).json(await effectiveLimits({ merchantId: merchant.id, currency: String(req.query.currency || "USD").toUpperCase() }));
});
