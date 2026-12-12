import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { listTransactions, paymentHistory, settlePending, settleTransaction, toTransaction } from "../services/payments.service.js";
import { balancesFor, ledgerFor, requestPayout, toPayout } from "../services/payout.service.js";
import { alertStaff } from "../services/notify.service.js";
import { toRefund } from "../services/refunds.service.js";
import { audit } from "../utils/audit.js";
import { toMajor } from "../utils/money.js";

const notFound = (res, what) => {
  res.status(404);
  throw Object.assign(new Error(`${what} not found`), { publicCode: "not_found" });
};

// ─────────────── The merchant dashboard: /panel ───────────────

const modeOf = (req) => (req.query.mode === "live" ? "live" : "test");

// GET /panel/transactions?mode=test&status=&method=&integration=&q=&limit=&starting_after=
export const getTransactionsPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const { status, method, q } = req.query;
  await settlePending({ merchantId: req.merchant.id, mode });

  const where = {
    merchantId: req.merchant.id,
    mode,
    ...(status ? { status: String(status) } : {}),
    ...(method ? { method: String(method) } : {}),
    ...(req.query.integration ? { integration: String(req.query.integration) } : {}),
    ...(req.query.customer ? { customerId: String(req.query.customer) } : {}),
    ...(q
      ? {
          OR: [
            { id: { contains: String(q) } },
            { reference: { contains: String(q), mode: "insensitive" } },
            { description: { contains: String(q), mode: "insensitive" } },
            { customerPhone: { contains: String(q).slice(-4) } },
          ],
        }
      : {}),
  };
  res.status(200).json(await listTransactions(where, req.query));
});

// GET /panel/transactions/:id — the payment, the customer's tries on its checkout and its log.
export const getTransactionPanel = asyncHandler(async (req, res) => {
  const found = await prisma.transaction.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });
  if (!found) notFound(res, "Transaction");

  const t = await settleTransaction(found);
  const attempts = await prisma.transactionAttempt.findMany({ where: { transactionId: t.id }, orderBy: { createdAt: "asc" } });

  res.status(200).json({
    ...toTransaction(t),
    merchant: { id: req.merchant.id, name: req.merchant.tradingName || req.merchant.legalName },
    attempts: attempts.map((a) => ({ action: a.action, outcome: a.outcome, durationMs: a.durationMs, createdAt: a.createdAt })),
    ...(await paymentHistory(t)),
    refunds: (await prisma.refund.findMany({ where: { transactionId: t.id }, orderBy: { createdAt: "asc" } })).map(toRefund),
    ledger: [], // see GET /panel/balance for the balance history
  });
});

// GET /panel/stats?mode=test — today, the last 30 days and a 7-day chart, per currency.
export const getStatsPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const since30 = new Date(Date.now() - 30 * 86400000);
  const startToday = new Date();
  startToday.setUTCHours(0, 0, 0, 0);
  const since7 = new Date(startToday.getTime() - 6 * 86400000);

  await settlePending({ merchantId: req.merchant.id, mode });
  const rows = await prisma.transaction.findMany({
    where: { merchantId: req.merchant.id, mode, createdAt: { gte: since30 }, status: { in: ["succeeded", "failed", "expired", "refunded", "partially_refunded"] } },
    select: { currency: true, amount: true, status: true, createdAt: true },
  });

  const byCurrency = new Map();
  for (const r of rows) {
    const s = byCurrency.get(r.currency) ?? { currency: r.currency, todayVolume: 0, todayCount: 0, volume30d: 0, finished: 0, won: 0, days: new Map() };
    const paid = r.status !== "failed" && r.status !== "expired";
    s.finished += 1;
    if (paid) {
      s.won += 1;
      s.volume30d += Number(r.amount);
      if (r.createdAt >= startToday) {
        s.todayVolume += Number(r.amount);
        s.todayCount += 1;
      }
      if (r.createdAt >= since7) {
        const day = r.createdAt.toISOString().slice(0, 10);
        const d = s.days.get(day) ?? { volume: 0, count: 0 };
        d.volume += Number(r.amount);
        d.count += 1;
        s.days.set(day, d);
      }
    }
    byCurrency.set(r.currency, s);
  }

  const data = [...byCurrency.values()].map((s) => ({
    currency: s.currency,
    todayVolume: s.todayVolume,
    todayCount: s.todayCount,
    volume30d: s.volume30d,
    successRate30d: s.finished ? s.won / s.finished : null,
    daily: Array.from({ length: 7 }, (_, i) => {
      const day = new Date(since7.getTime() + i * 86400000).toISOString().slice(0, 10);
      return { day, ...(s.days.get(day) ?? { volume: 0, count: 0 }) };
    }),
  }));

  res.status(200).json({ data });
});

// GET /panel/balance?mode=test — what can be paid out per currency, its recent history and the payouts.
export const getBalancePanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const merchantId = req.merchant.id;
  await settlePending({ merchantId, mode });

  const [sums, ledger, payouts] = await Promise.all([
    balancesFor(merchantId, mode),
    ledgerFor(merchantId, mode, 100),
    prisma.payout.findMany({ where: { merchantId, mode }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);

  res.status(200).json({
    mode,
    balances: [...sums].map(([currency, balance]) => ({ currency, balance })),
    ledger: ledger.map((l, i) => ({ id: i + 1, ...l })),
    payouts: payouts.map(toPayout),
  });
});

// POST /panel/payouts { mode, currency, amount } — owner and admins ask for money from the balance.
export const createPayoutPanel = asyncHandler(async (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") {
    res.status(403);
    throw new Error("Only the owner or an admin can request a payout");
  }
  const { mode, currency, amount } = req.body;
  const payout = await requestPayout({ merchantId: req.merchant.id, memberId: req.member.id, mode, currency, amount });
  await audit(req, { action: "payout.requested", merchantId: req.merchant.id, target: payout.id, details: { mode, currency, amount } });
  if (mode === "live") {
    const name = req.merchant.tradingName || req.merchant.legalName;
    await alertStaff(["finance"], { heading: `Payout to send: ${toMajor(amount, currency)} ${currency}`, body: `${name} asked for a payout of ${toMajor(amount, currency)} ${currency} to ${payout.accountLabel}.`, path: "/admin/payouts", merchantId: req.merchant.id });
  }
  res.status(201).json(toPayout(payout));
});

// GET /panel/reports?mode=test&from=2026-11-01&to=2026-11-30 — totals, methods and days for a period (UTC, both days included).
export const getReportPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !isNaN(Date.parse(`${s}T00:00:00Z`)) ? String(s) : null);
  const today = new Date().toISOString().slice(0, 10);
  const to = day(req.query.to) ?? today;
  const from = day(req.query.from) ?? new Date(Date.parse(`${to}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10);
  if (from > to) {
    res.status(400);
    throw Object.assign(new Error("from must be on or before to"), { publicCode: "invalid_request" });
  }

  await settlePending({ merchantId: req.merchant.id, mode });
  const [rows, providers] = await Promise.all([
    prisma.transaction.findMany({
      where: { merchantId: req.merchant.id, mode, createdAt: { gte: new Date(`${from}T00:00:00Z`), lt: new Date(Date.parse(`${to}T00:00:00Z`) + 86400000) } },
      select: { currency: true, method: true, status: true, amount: true, feeAmount: true, netAmount: true, amountRefunded: true, createdAt: true },
    }),
    prisma.provider.findMany({ select: { code: true, name: true } }),
  ]);
  const names = new Map(providers.map((p) => [p.code, p.name]));

  const totals = new Map();
  const methods = new Map();
  const days = new Map();
  const get = (map, key, empty) => map.get(key) ?? map.set(key, empty).get(key);

  for (const r of rows) {
    const paid = ["succeeded", "refunded", "partially_refunded"].includes(r.status);
    const finished = paid || r.status === "failed" || r.status === "expired";
    const [amount, fee, net] = [Number(r.amount), Number(r.feeAmount), Number(r.netAmount)];

    const t = get(totals, r.currency, { currency: r.currency, attempts: 0, payments: 0, failed: 0, expired: 0, volume: 0, fees: 0, net: 0, refunded: 0 });
    t.attempts += 1;
    if (r.status === "failed") t.failed += 1;
    if (r.status === "expired") t.expired += 1;

    const m = get(methods, `${r.currency}:${r.method}`, { currency: r.currency, method: r.method, method_name: names.get(r.method) ?? r.method, payments: 0, completed: 0, volume: 0 });
    if (finished) m.completed += 1;
    if (!paid) continue;

    t.payments += 1;
    t.volume += amount;
    t.fees += fee;
    t.net += net;
    t.refunded += Number(r.amountRefunded);
    m.payments += 1;
    m.volume += amount;

    const d = get(days, `${r.currency}:${r.createdAt.toISOString().slice(0, 10)}`, { currency: r.currency, day: r.createdAt.toISOString().slice(0, 10), payments: 0, volume: 0, net: 0 });
    d.payments += 1;
    d.volume += amount;
    d.net += net;
  }

  res.status(200).json({
    from,
    to,
    totals: [...totals.values()].sort((a, b) => b.volume - a.volume),
    by_method: [...methods.values()].map((m) => ({ ...m, success_rate: m.completed ? m.payments / m.completed : null })).sort((a, b) => b.volume - a.volume),
    by_day: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
  });
});
