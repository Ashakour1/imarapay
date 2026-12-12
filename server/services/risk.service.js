import prisma from "../db/prisma.js";

// Risk: flags on unusual payments, and how much of their daily limits businesses have used.
// Flags only warn staff (the panel's Risk page); they never block a payment. Limits block, in payments.service.js.

/** The rules. Keep the labels in panel/lib/risk.ts in step. */
export const RISK_RULES = {
  velocity_same_phone: { payments: 5, withinMinutes: 10 }, // 5+ payments from one phone in 10 minutes
  unusual_amount: { times: 5, overDays: 30, minHistory: 5 }, // more than 5× the 30-day average, once there's history
};

export const startOfTodayUtc = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

/** Payments that count towards limits and averages: ones that went through or may still. */
const COUNTED = { in: ["pending", "succeeded"] };

/**
 * Which flags a new payment gets. Call it before saving the payment.
 * `phoneHash` is the per-business hash of the customer's phone (utils/phone.js).
 */
export const riskFlagsFor = async ({ merchantId, mode, currency, amount, phoneHash }) => {
  const { velocity_same_phone: v, unusual_amount: u } = RISK_RULES;
  const now = Date.now();

  const [samePhone, history] = await Promise.all([
    phoneHash
      ? prisma.transaction.count({
          where: { merchantId, mode, customerPhoneHash: phoneHash, createdAt: { gte: new Date(now - v.withinMinutes * 60_000) } },
        })
      : 0,
    prisma.transaction.aggregate({
      where: { merchantId, mode, currency, status: COUNTED, createdAt: { gte: new Date(now - u.overDays * 86_400_000) } },
      _avg: { amount: true },
      _count: true,
    }),
  ]);

  const flags = [];
  // This payment plus the ones already made from the same phone.
  if (samePhone + 1 >= v.payments) flags.push("velocity_same_phone");
  const avg = Number(history._avg.amount ?? 0);
  if (history._count >= u.minHistory && avg > 0 && amount > avg * u.times) flags.push("unusual_amount");
  return flags;
};

const merchantName = (m) => (m ? m.tradingName || m.legalName : null);

/**
 * What the Risk page shows: flagged payments in the last `days`, and every business with a daily
 * limit, with what it has used today (UTC), busiest first.
 */
export const riskOverview = async ({ mode, days }) => {
  const since = new Date(Date.now() - days * 86_400_000);

  const [flagged, limits] = await Promise.all([
    prisma.transaction.findMany({
      where: { mode, riskFlags: { isEmpty: false }, createdAt: { gte: since } },
      include: { merchant: { select: { legalName: true, tradingName: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.merchantLimit.findMany({
      where: { OR: [{ maxDailyVolume: { not: null } }, { maxDailyCount: { not: null } }] },
      include: { merchant: { select: { legalName: true, tradingName: true } } },
    }),
  ]);

  let today = [];
  if (limits.length) {
    today = await prisma.transaction.groupBy({
      by: ["merchantId", "currency"],
      where: { mode, status: COUNTED, createdAt: { gte: startOfTodayUtc() }, merchantId: { in: [...new Set(limits.map((l) => l.merchantId))] } },
      _sum: { amount: true },
      _count: true,
    });
  }
  const used = new Map(today.map((t) => [`${t.merchantId}:${t.currency}`, { volume: Number(t._sum.amount ?? 0), count: t._count }]));

  return {
    flagged: flagged.map((t) => ({
      id: t.id,
      amount: Number(t.amount),
      currency: t.currency,
      method: t.method,
      status: t.status,
      customer_phone: t.customerPhone,
      risk_flags: t.riskFlags,
      created_at: t.createdAt,
      merchant_id: t.merchantId,
      merchant_name: merchantName(t.merchant),
    })),
    limits: limits
      .map((l) => {
        const { volume, count } = used.get(`${l.merchantId}:${l.currency}`) ?? { volume: 0, count: 0 };
        const maxVolume = l.maxDailyVolume === null ? null : Number(l.maxDailyVolume);
        const ratios = [maxVolume ? volume / maxVolume : null, l.maxDailyCount ? count / l.maxDailyCount : null].filter((r) => r !== null);
        return {
          merchant_id: l.merchantId,
          merchant_name: merchantName(l.merchant),
          currency: l.currency,
          max_daily_volume: maxVolume,
          max_daily_count: l.maxDailyCount,
          volume,
          count,
          usage: ratios.length ? Math.max(...ratios) : 0,
        };
      })
      .sort((a, b) => b.usage - a.usage),
  };
};
