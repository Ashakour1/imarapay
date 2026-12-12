import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import {
  availableMethods,
  createCheckoutSession,
  payCheckoutSession,
  refreshSession,
  settlePending,
  settleTransaction,
  toSession,
  toTransaction,
} from "../services/payments/index.js";

const notFound = (res, what) => {
  res.status(404);
  throw Object.assign(new Error(`${what} not found`), { publicCode: "not_found" });
};

// The successful payment of a session, if any.
const paidTransactionId = async (session) =>
  session.status === "paid" ? ((await prisma.transaction.findFirst({ where: { checkoutSessionId: session.id, status: "succeeded" }, select: { id: true } }))?.id ?? null) : null;

// ─────────────── Public API for businesses' servers: /v1 ───────────────

// POST /v1/checkout/sessions — returns { id, url, … }; send the customer to `url`.
export const createSessionApi = asyncHandler(async (req, res) => {
  const session = await createCheckoutSession({ ...req.body, merchant: req.merchant, mode: req.mode, source: "api", apiKeyId: req.apiKey.id });
  res.status(201).json(toSession(session));
});

// GET /v1/checkout/sessions/:id
export const getSessionApi = asyncHandler(async (req, res) => {
  const found = await prisma.checkoutSession.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id, mode: req.mode } });
  if (!found) notFound(res, "Checkout session");

  const session = await refreshSession(found);
  res.status(200).json(toSession(session, await paidTransactionId(session)));
});

// GET /v1/transactions/:id — check how a payment went.
export const getTransactionApi = asyncHandler(async (req, res) => {
  const found = await prisma.transaction.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id, mode: req.mode } });
  if (!found) notFound(res, "Transaction");

  res.status(200).json(toTransaction(await settleTransaction(found)));
});

// GET /v1/transactions?limit=25&starting_after=txn_…&status=succeeded
export const listTransactionsApi = asyncHandler(async (req, res) => {
  const where = { merchantId: req.merchant.id, mode: req.mode, ...(req.query.status ? { status: String(req.query.status) } : {}) };
  await settlePending({ merchantId: req.merchant.id, mode: req.mode });
  res.status(200).json(await page(where, req.query));
});

// ─────────────── The hosted page itself: /checkout (no sign-in; the id is the key) ───────────────

/** What the hosted page needs to draw itself. Nothing private about the business or other customers. */
const publicView = async (found) => {
  const session = await refreshSession(found);
  const [merchant, latest, methods] = await Promise.all([
    prisma.merchant.findUnique({ where: { id: session.merchantId }, select: { legalName: true, tradingName: true } }),
    prisma.transaction.findFirst({ where: { checkoutSessionId: session.id }, orderBy: { createdAt: "desc" } }),
    session.status === "open" ? availableMethods({ mode: session.mode, currency: session.currency, allowed: session.methods }) : [],
  ]);

  const successUrl = session.successUrl ? `${session.successUrl}${session.successUrl.includes("?") ? "&" : "?"}session_id=${session.id}` : null;

  return {
    id: session.id,
    status: session.status,
    mode: session.mode,
    amount: Number(session.amount),
    currency: session.currency,
    description: session.description,
    reference: session.reference,
    merchant: { name: merchant.tradingName || merchant.legalName },
    methods: methods.map((m) => ({ code: m.code, name: m.name, type: m.type, logo: m.logo })),
    successUrl,
    cancelUrl: session.cancelUrl,
    expiresAt: session.expiresAt,
    payment: latest
      ? {
          id: latest.id,
          status: latest.status,
          method: latest.method,
          phone: latest.customerPhone,
          failure: latest.failureCode ? { code: latest.failureCode, message: latest.failureMessage } : null,
          expiresAt: latest.expiresAt,
        }
      : null,
  };
};

const findPublicSession = async (req, res) => {
  const session = /^cs_[0-9A-Za-z]{20,}$/.test(req.params.id) ? await prisma.checkoutSession.findUnique({ where: { id: req.params.id } }) : null;
  if (!session) notFound(res, "Payment page");
  return session;
};

// GET /checkout/:id — the page loads this, then asks again every couple of seconds while waiting.
export const getCheckout = asyncHandler(async (req, res) => {
  res.status(200).json(await publicView(await findPublicSession(req, res)));
});

// POST /checkout/:id/pay { method, phone } — sends the payment prompt to the customer's phone.
export const payCheckout = asyncHandler(async (req, res) => {
  const session = await refreshSession(await findPublicSession(req, res));
  await payCheckoutSession({ session, method: req.body.method, phone: req.body.phone });
  res.status(201).json(await publicView(session));
});

// ─────────────── The merchant dashboard: /panel ───────────────

// One page of transactions, newest first. `starting_after` = the last id of the previous page.
const page = async (where, query) => {
  const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
  let cursorFilter = {};
  if (query.starting_after) {
    const after = await prisma.transaction.findFirst({ where: { ...where, id: String(query.starting_after) }, select: { createdAt: true } });
    if (after) cursorFilter = { createdAt: { lt: after.createdAt } };
  }
  const rows = await prisma.transaction.findMany({ where: { ...where, ...cursorFilter }, orderBy: { createdAt: "desc" }, take: limit + 1 });
  return { data: rows.slice(0, limit).map((t) => toTransaction(t)), hasMore: rows.length > limit };
};

const modeOf = (req) => (req.query.mode === "live" ? "live" : "test");

// GET /panel/transactions?mode=test&status=&method=&q=&limit=&starting_after=
export const getTransactionsPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const { status, method, q } = req.query;
  await settlePending({ merchantId: req.merchant.id, mode });

  const where = {
    merchantId: req.merchant.id,
    mode,
    ...(status ? { status: String(status) } : {}),
    ...(method ? { method: String(method) } : {}),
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
  res.status(200).json(await page(where, req.query));
});

// GET /panel/transactions/:id — the payment with its attempts.
export const getTransactionPanel = asyncHandler(async (req, res) => {
  const found = await prisma.transaction.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });
  if (!found) notFound(res, "Transaction");

  const t = await settleTransaction(found);
  const attempts = await prisma.transactionAttempt.findMany({ where: { transactionId: t.id }, orderBy: { createdAt: "asc" } });

  res.status(200).json({
    ...toTransaction(t),
    merchant: { id: req.merchant.id, name: req.merchant.tradingName || req.merchant.legalName },
    attempts: attempts.map((a) => ({ action: a.action, outcome: a.outcome, response: a.response, durationMs: a.durationMs, createdAt: a.createdAt })),
    refunds: [], // refunds arrive in part 3
    ledger: [], // the ledger arrives in part 3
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

// GET /panel/providers?mode=test&currency=USD — what customers can pay with (for payment links).
export const getProvidersPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const providers = await prisma.provider.findMany({
    where: { status: "active", ...(mode === "live" ? { liveEnabled: true } : { testEnabled: true }), ...(req.query.currency ? { currencies: { has: String(req.query.currency) } } : {}) },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });
  res.status(200).json({ data: providers.map((p) => ({ code: p.code, name: p.name, type: p.type, logo: p.logo, currencies: p.currencies, minAmount: Number(p.minAmount), maxAmount: p.maxAmount === null ? null : Number(p.maxAmount) })) });
});

// GET /panel/payment-links?mode=test — checkout pages, newest first, with how they went.
export const getPaymentLinks = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  const sessions = await prisma.checkoutSession.findMany({
    where: { merchantId: req.merchant.id, mode },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const fresh = await Promise.all(sessions.map(refreshSession));
  const paid = await prisma.transaction.findMany({ where: { checkoutSessionId: { in: fresh.map((s) => s.id) }, status: "succeeded" }, select: { id: true, checkoutSessionId: true } });
  const paidBy = new Map(paid.map((t) => [t.checkoutSessionId, t.id]));

  res.status(200).json({ data: fresh.map((s) => toSession(s, paidBy.get(s.id) ?? null)) });
});

// POST /panel/payment-links — a checkout page made in the dashboard, to share by WhatsApp or SMS.
export const createPaymentLink = asyncHandler(async (req, res) => {
  if (req.member.role === "viewer") {
    res.status(403);
    throw new Error("Viewers can't create payment links");
  }

  const { mode, expiresInDays, ...rest } = req.body;
  const session = await createCheckoutSession({
    ...rest,
    merchant: req.merchant,
    mode,
    source: "dashboard",
    createdBy: req.member.id,
    expiresInMinutes: expiresInDays * 24 * 60,
  });

  res.status(201).json(toSession(session));
});
