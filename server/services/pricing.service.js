import prisma from "../db/prisma.js";

// The money rules for a payment. The business pays two fees:
//   gateway fee         what the gateway (WaafiPay…) charges: provider commissions, passed on
//   ImaraPay commission what we earn: fee rules (default, or a custom one per business), can be switched off per gateway
// All amounts are whole numbers in the smallest unit (cents).

// percent in basis points (100 = 1%) of an amount, rounded to the nearest cent
const percentOf = (amount, bps) => Math.round((Number(amount) * bps) / 10000);

// fee = percent + fixed, then kept between the minimum and the maximum
const applyRate = (amount, { percentBps, fixedAmount, min, max }) => {
  let value = percentOf(amount, percentBps) + Number(fixedAmount);
  if (value < Number(min)) value = Number(min);
  if (max !== null && max !== undefined && value > Number(max)) value = Number(max);
  return value;
};

// The fee rule for this business, provider and currency. The most specific one wins:
//   1. this business + this currency   2. this business, any currency
//   3. default + this currency         4. default, any currency
export const findFeeRule = async ({ merchantId, method, currency }) => {
  const rules = await prisma.feeRule.findMany({
    where: {
      method,
      OR: [{ merchantId }, { merchantId: null }],
      AND: [{ OR: [{ currency }, { currency: null }] }],
    },
  });

  const score = (r) => (r.merchantId ? 2 : 0) + (r.currency ? 1 : 0);
  return rules.sort((a, b) => score(b) - score(a))[0] ?? null;
};

export const feeFor = (amount, rule) =>
  rule ? applyRate(amount, { percentBps: rule.percentBps, fixedAmount: rule.fixedAmount, min: rule.minFee, max: rule.maxFee }) : 0;

// The provider's commission rate in force at a moment. A currency-specific rate beats "all currencies".
export const findCommission = async ({ providerCode, currency, at = new Date() }) => {
  const rates = await prisma.providerCommission.findMany({
    where: { providerCode, validFrom: { lte: at }, OR: [{ currency }, { currency: null }] },
    orderBy: { validFrom: "desc" },
  });
  return rates.find((r) => r.currency === currency) ?? rates.find((r) => r.currency === null) ?? null;
};

export const commissionFor = (amount, rate) =>
  rate ? applyRate(amount, { percentBps: rate.percentBps, fixedAmount: rate.fixedAmount, min: rate.minAmount, max: rate.maxAmount }) : 0;

// The full breakdown for one payment: fee = gateway fee + ImaraPay commission.
export const quote = async ({ merchantId, method, currency, amount }) => {
  const [rule, rate, provider] = await Promise.all([
    findFeeRule({ merchantId, method, currency }),
    findCommission({ providerCode: method, currency }),
    prisma.provider.findUnique({ where: { code: method }, select: { imarapayFeeEnabled: true } }),
  ]);
  const gatewayFee = commissionFor(amount, rate);
  const imarapayFee = provider?.imarapayFeeEnabled === false ? 0 : feeFor(amount, rule);
  const fee = gatewayFee + imarapayFee;
  return { amount: Number(amount), fee, net: Number(amount) - fee, gatewayFee, imarapayFee, providerCost: gatewayFee, margin: imarapayFee, feeRuleId: rule?.id ?? null };
};

// The caps that apply to a business in a currency: its own limits first, then its plan's.
export const effectiveLimits = async ({ merchantId, currency }) => {
  const [own, merchant] = await Promise.all([
    prisma.merchantLimit.findUnique({ where: { merchantId_currency: { merchantId, currency } } }),
    prisma.merchant.findUnique({ where: { id: merchantId }, include: { tier: true } }),
  ]);
  return {
    maxPerTransaction: own?.maxPerTransaction ?? merchant?.tier?.maxPerTransaction ?? null,
    maxDailyVolume: own?.maxDailyVolume ?? null,
    maxDailyCount: own?.maxDailyCount ?? null,
    maxMonthlyVolume: merchant?.tier?.maxMonthlyVolume ?? null,
    source: own ? "merchant" : "tier",
  };
};
