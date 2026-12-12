import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { toAuditRow } from "../utils/audit.js";
import { deliveryMode } from "../utils/email.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// GET /admin/stats — the numbers on the admin Overview and the sidebar badges.
export const getStats = asyncHandler(async (req, res) => {
  const [awaitingReview, active, pending, suspended, newThisWeek, total, oldest, byCountry, unverifiedPayouts, newMessages, payoutsWaiting, refundsWaiting, adjustmentsWaiting] = await Promise.all([
    prisma.merchant.count({ where: { kybStatus: "submitted" } }),
    prisma.merchant.count({ where: { status: "active" } }),
    prisma.merchant.count({ where: { status: "pending" } }),
    prisma.merchant.count({ where: { status: "suspended" } }),
    prisma.merchant.count({ where: { createdAt: { gte: new Date(Date.now() - WEEK_MS) } } }),
    prisma.merchant.count({ where: { status: { not: "closed" } } }),
    prisma.merchant.findFirst({ where: { kybStatus: "submitted" }, orderBy: { updatedAt: "asc" }, select: { updatedAt: true } }),
    prisma.merchant.groupBy({ by: ["country"], where: { status: { not: "closed" } }, _count: { _all: true } }),
    prisma.payoutAccount.count({ where: { verifiedAt: null } }),
    prisma.contactMessage.count({ where: { status: "new" } }),
    prisma.payout.count({ where: { status: "requested" } }),
    prisma.refund.count({ where: { status: "pending_approval" } }),
    prisma.balanceAdjustment.count({ where: { status: "pending_approval" } }),
  ]);

  res.status(200).json({
    awaitingReview,
    active,
    pending,
    suspended,
    newThisWeek,
    total,
    oldestSubmission: oldest?.updatedAt ?? null,
    byCountry: byCountry.map((c) => ({ country: c.country, n: c._count._all })).sort((a, b) => b.n - a.n),
    unverifiedPayouts,
    newMessages,
    payoutsWaiting,
    approvalsWaiting: refundsWaiting + adjustmentsWaiting, // refunds and balance changes waiting for a second staff member
  });
});

// GET /admin/stats/payments?mode=live — payments across every business, for the admin Overview.
// Fees and profit only for super admin and finance.
export const getPaymentStats = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  const money = ["super_admin", "finance"].includes(req.user.role);
  const DAY_MS = 86_400_000;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since14 = new Date(today.getTime() - 13 * DAY_MS);
  const since30 = new Date(today.getTime() - 29 * DAY_MS);
  const PAID = ["succeeded", "refunded", "partially_refunded"];
  const FINISHED = [...PAID, "failed", "expired"];
  const sum = { amount: true, feeAmount: true, providerCost: true };

  const [byStatus, todays, daily, byMethod, failures, top, pending, providers] = await Promise.all([
    prisma.transaction.groupBy({ by: ["currency", "status"], where: { mode, createdAt: { gte: since30 }, status: { in: FINISHED } }, _sum: sum, _count: true }),
    prisma.transaction.groupBy({ by: ["currency"], where: { mode, createdAt: { gte: today }, status: { in: PAID } }, _sum: sum, _count: true }),
    prisma.$queryRaw`
      SELECT to_char((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day, currency, COUNT(*)::int AS count, SUM(amount)::bigint AS volume
      FROM transactions
      WHERE mode = ${mode}::mode AND status::text = ANY(${PAID}) AND created_at >= ${since14}
      GROUP BY 1, 2`,
    prisma.transaction.groupBy({ by: ["method", "currency", "status"], where: { mode, createdAt: { gte: since30 }, status: { in: FINISHED } }, _sum: { amount: true }, _count: true }),
    prisma.transaction.groupBy({ by: ["failureCode"], where: { mode, createdAt: { gte: since30 }, status: { in: ["failed", "expired"] } }, _count: true }),
    prisma.transaction.groupBy({ by: ["merchantId", "currency"], where: { mode, createdAt: { gte: since30 }, status: { in: PAID } }, _sum: { amount: true }, _count: true, orderBy: { _sum: { amount: "desc" } }, take: 5 }),
    prisma.transaction.count({ where: { mode, status: "pending" } }),
    prisma.provider.findMany({ select: { code: true, name: true } }),
  ]);

  const merchants = await prisma.merchant.findMany({ where: { id: { in: top.map((t) => t.merchantId) } }, select: { id: true, legalName: true, tradingName: true } });
  const merchantName = new Map(merchants.map((m) => [m.id, m.tradingName || m.legalName]));
  const providerName = new Map(providers.map((p) => [p.code, p.name]));

  // One summary per currency.
  const currencies = new Map();
  const get = (currency) => {
    if (!currencies.has(currency)) currencies.set(currency, { currency, todayVolume: 0, todayCount: 0, volume30d: 0, count30d: 0, finished30d: 0, fees30d: 0, cost30d: 0, days: new Map() });
    return currencies.get(currency);
  };
  for (const g of byStatus) {
    const c = get(g.currency);
    c.finished30d += g._count;
    if (PAID.includes(g.status)) {
      c.count30d += g._count;
      c.volume30d += Number(g._sum.amount ?? 0);
      c.fees30d += Number(g._sum.feeAmount ?? 0);
      c.cost30d += Number(g._sum.providerCost ?? 0);
    }
  }
  for (const g of todays) {
    const c = get(g.currency);
    c.todayVolume = Number(g._sum.amount ?? 0);
    c.todayCount = g._count;
  }
  for (const d of daily) get(d.currency).days.set(d.day, { volume: Number(d.volume), count: d.count });

  const data = [...currencies.values()]
    .map((c) => ({
      currency: c.currency,
      todayVolume: c.todayVolume,
      todayCount: c.todayCount,
      volume30d: c.volume30d,
      count30d: c.count30d,
      successRate30d: c.finished30d ? c.count30d / c.finished30d : null,
      ...(money ? { fees30d: c.fees30d, profit30d: c.fees30d - c.cost30d } : {}),
      daily: Array.from({ length: 14 }, (_, i) => {
        const day = new Date(since14.getTime() + i * DAY_MS).toISOString().slice(0, 10);
        return { day, ...(c.days.get(day) ?? { volume: 0, count: 0 }) };
      }),
    }))
    .sort((a, b) => b.volume30d - a.volume30d);

  // One row per gateway and currency.
  const methods = new Map();
  for (const g of byMethod) {
    const key = `${g.method}:${g.currency}`;
    const m = methods.get(key) ?? { code: g.method, name: providerName.get(g.method) ?? g.method, currency: g.currency, volume: 0, count: 0, finished: 0 };
    m.finished += g._count;
    if (PAID.includes(g.status)) {
      m.count += g._count;
      m.volume += Number(g._sum.amount ?? 0);
    }
    methods.set(key, m);
  }

  res.status(200).json({
    mode,
    data,
    pending,
    byMethod: [...methods.values()].map(({ finished, ...m }) => ({ ...m, successRate: finished ? m.count / finished : null })).sort((a, b) => b.volume - a.volume),
    failures: failures.map((f) => ({ code: f.failureCode ?? "unknown", count: f._count })).sort((a, b) => b.count - a.count),
    topMerchants: top.map((t) => ({ id: t.merchantId, name: merchantName.get(t.merchantId) ?? "—", currency: t.currency, volume: Number(t._sum.amount ?? 0), count: t._count })),
  });
});

// GET /admin/audit?limit=50&before=<id> — newest first; `before` loads older pages.
export const getAudit = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const before = /^\d+$/.test(String(req.query.before ?? "")) ? BigInt(req.query.before) : null;

  const rows = await prisma.auditLog.findMany({
    where: before ? { id: { lt: before } } : {},
    orderBy: { id: "desc" },
    take: limit,
  });

  // Business names for the rows that have one.
  const ids = [...new Set(rows.map((r) => r.merchantId).filter(Boolean))];
  const merchants = await prisma.merchant.findMany({ where: { id: { in: ids } }, select: { id: true, legalName: true, tradingName: true } });
  const names = new Map(merchants.map((m) => [m.id, m.tradingName || m.legalName]));

  res.status(200).json({ data: rows.map((r) => toAuditRow(r, names.get(r.merchantId))) });
});

// GET /admin/emails?q=&template= — every email the platform sent.
export const getEmails = asyncHandler(async (req, res) => {
  const { q, template } = req.query;

  const rows = await prisma.emailOutbox.findMany({
    where: {
      ...(template ? { template } : {}),
      ...(q ? { OR: [{ toEmail: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
    },
    include: { merchant: { select: { legalName: true, tradingName: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  res.status(200).json({
    delivery: await deliveryMode(),
    data: rows.map(({ merchant, html, textBody, ...e }) => ({
      ...e,
      merchantName: merchant ? merchant.tradingName || merchant.legalName : null,
    })),
  });
});

// GET /admin/emails/:id — one email with its content, to see exactly what was sent.
export const getEmail = asyncHandler(async (req, res) => {
  const email = await prisma.emailOutbox.findUnique({
    where: { id: req.params.id },
    include: { merchant: { select: { legalName: true, tradingName: true } } },
  });

  if (!email) {
    res.status(404);
    throw new Error("Email not found");
  }

  const { merchant, ...e } = email;
  res.status(200).json({ ...e, merchantName: merchant ? merchant.tradingName || merchant.legalName : null });
});
