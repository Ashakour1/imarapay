import prisma from "../db/prisma.js";
import { SETTLED } from "./recon.service.js";

// Revenue: what businesses paid ImaraPay in fees, minus what each operator charged us.
// Counts payments that went through (refunded ones too: ImaraPay keeps its fee on refunds).

const DAY_MS = 86_400_000;

export const revenueReport = async ({ mode, days }) => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  // Whole UTC days, including today.
  const since = new Date(today.getTime() - (days - 1) * DAY_MS);
  const where = { mode, status: { in: SETTLED }, succeededAt: { gte: since } };
  const sum = { amount: true, feeAmount: true, providerCost: true, amountRefunded: true };

  const [byGateway, byMerchant, daily, providers] = await Promise.all([
    prisma.transaction.groupBy({ by: ["method", "currency"], where, _sum: sum, _count: true }),
    prisma.transaction.groupBy({ by: ["merchantId", "currency"], where, _sum: sum, _count: true, orderBy: { _sum: { feeAmount: "desc" } }, take: 10 }),
    prisma.$queryRaw`
      SELECT to_char((succeeded_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day, currency,
             COUNT(*)::int AS payments, SUM(amount)::bigint AS volume,
             SUM(fee_amount)::bigint AS fees, SUM(provider_cost)::bigint AS cost
      FROM transactions
      WHERE mode = ${mode}::mode AND status::text = ANY(${SETTLED}) AND succeeded_at >= ${since}
      GROUP BY 1, 2
      ORDER BY 1`,
    prisma.provider.findMany({ select: { code: true, name: true, operator: true } }),
  ]);

  const merchants = await prisma.merchant.findMany({
    where: { id: { in: byMerchant.map((m) => m.merchantId) } },
    select: { id: true, legalName: true, tradingName: true },
  });
  const providerBy = new Map(providers.map((p) => [p.code, p]));
  const merchantBy = new Map(merchants.map((m) => [m.id, m.tradingName || m.legalName]));

  const money = (s) => {
    const fees = Number(s.feeAmount ?? 0);
    const cost = Number(s.providerCost ?? 0);
    return { volume: Number(s.amount ?? 0), fees, cost, refunded: Number(s.amountRefunded ?? 0), profit: fees - cost, margin: fees ? (fees - cost) / fees : null };
  };

  return {
    since: since.toISOString().slice(0, 10),
    until: today.toISOString().slice(0, 10),
    data: byGateway
      .map((g) => ({
        code: g.method,
        name: providerBy.get(g.method)?.name ?? g.method,
        operator: providerBy.get(g.method)?.operator ?? "",
        currency: g.currency,
        payments: g._count,
        ...money(g._sum),
      }))
      .sort((a, b) => b.profit - a.profit),
    merchants: byMerchant.map((m) => ({ id: m.merchantId, name: merchantBy.get(m.merchantId) ?? "—", currency: m.currency, payments: m._count, ...money(m._sum) })),
    daily: daily.map((d) => ({ day: d.day, currency: d.currency, payments: d.payments, volume: Number(d.volume), fees: Number(d.fees), cost: Number(d.cost), profit: Number(d.fees) - Number(d.cost) })),
  };
};
