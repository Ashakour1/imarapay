import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { prepare } from "../services/blocklist.service.js";
import { balancesFor } from "../services/payout.service.js";
import { decide, requestAdjustment, requestRefund, toAdjustment, toRefund } from "../services/refunds.service.js";
import { audit } from "../utils/audit.js";
import { toMajor } from "../utils/money.js";
import { hashPhone, normalizePhone } from "../utils/phone.js";

// Admin console tools: search, alerts, gateway health, blocklist, and staff money actions with approvals.

const HOUR_MS = 3_600_000;
const name = (m) => m.tradingName || m.legalName;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ─────────── Search (Ctrl+K) ───────────

const STATUS_WORDS = { succeeded: "paid", partially_refunded: "partly refunded", pending: "waiting" };

// GET /admin/search?q= — businesses, payments (id, order reference, phone), payouts and business people.
export const search = asyncHandler(async (req, res) => {
  const q = String(req.query.q ?? "").trim().slice(0, 100);
  if (q.length < 2) return res.status(200).json({ results: [] });

  const text = { contains: q, mode: "insensitive" };
  const phone = /\d{6,}/.test(q.replace(/\D/g, "")) ? normalizePhone(q) : null;
  const merchantIds = phone ? (await prisma.merchant.findMany({ select: { id: true } })).map((m) => m.id) : [];

  const [merchants, payments, payouts, people] = await Promise.all([
    prisma.merchant.findMany({
      where: { OR: [{ legalName: text }, { tradingName: text }, { registrationNo: text }, { owner: { email: text } }, ...(UUID.test(q) ? [{ id: q }] : [])] },
      take: 5,
      orderBy: { createdAt: "desc" },
    }),
    prisma.transaction.findMany({
      where: {
        OR: [
          { id: q },
          { reference: text },
          { providerRef: q },
          { checkoutSessionId: q },
          ...(phone ? [{ customerPhoneHash: { in: merchantIds.map((id) => hashPhone(id, phone)) } }] : []),
        ],
      },
      include: { merchant: { select: { legalName: true, tradingName: true } } },
      take: 6,
      orderBy: { createdAt: "desc" },
    }),
    prisma.payout.findMany({
      where: { OR: [{ reference: text }, ...(UUID.test(q) ? [{ id: q }] : [])] },
      include: { merchant: { select: { legalName: true, tradingName: true } } },
      take: 4,
      orderBy: { createdAt: "desc" },
    }),
    prisma.merchantUser.findMany({ where: { status: { not: "deleted" }, OR: [{ fullName: text }, { email: text }] }, include: { merchant: { select: { legalName: true, tradingName: true } } }, take: 4 }),
  ]);

  res.status(200).json({
    results: [
      ...merchants.map((m) => ({ type: "business", id: m.id, title: name(m), detail: `${m.country} · ${m.status}`, href: `/admin/merchants/${m.id}` })),
      ...payments.map((t) => ({ type: "payment", id: t.id, title: `${toMajor(t.amount, t.currency)} ${t.currency} · ${STATUS_WORDS[t.status] ?? t.status}`, detail: `${name(t.merchant)} · ${t.customerPhone ?? t.id}${t.mode === "test" ? " · test" : ""}`, href: `/admin/transactions/${t.id}` })),
      ...payouts.map((p) => ({ type: "payout", id: p.id, title: `${toMajor(p.amount, p.currency)} ${p.currency} payout · ${p.status}`, detail: name(p.merchant), href: `/admin/payouts?status=${p.status}` })),
      ...people.map((u) => ({ type: "person", id: u.id, title: u.fullName, detail: `${u.email} · ${name(u.merchant)}`, href: `/admin/merchants/${u.merchantId}?tab=users` })),
    ],
  });
});

// ─────────── Gateway health ───────────

// Errors that are the gateway's fault, not the customer's (a declined PIN isn't a gateway problem).
const GATEWAY_ERRORS = ["gateway_error", "gateway_unavailable", "provider_not_connected"];

const healthOf = async (mode) => {
  const since = new Date(Date.now() - 24 * HOUR_MS);
  const [providers, rows, durations] = await Promise.all([
    prisma.provider.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.transaction.findMany({ where: { mode, createdAt: { gte: since }, status: { not: "pending" } }, select: { method: true, status: true, failureCode: true, failureMessage: true, createdAt: true } }),
    prisma.$queryRaw`
      SELECT a.provider, AVG(a.duration_ms)::int AS avg_ms
      FROM transaction_attempts a JOIN transactions t ON t.id = a.transaction_id
      WHERE a.action = 'initiate' AND a.created_at >= ${since} AND t.mode = ${mode}::mode
      GROUP BY a.provider`,
  ]);

  return providers.map((p) => {
    const mine = rows.filter((r) => r.method === p.code);
    const lastHour = mine.filter((r) => r.createdAt >= new Date(Date.now() - HOUR_MS));
    const ok = (list) => list.filter((r) => ["succeeded", "refunded", "partially_refunded"].includes(r.status)).length;
    const errors = (list) => list.filter((r) => GATEWAY_ERRORS.includes(r.failureCode)).length;
    const rate = (n, list) => (list.length ? Math.round((n / list.length) * 100) : null);

    const hours = Array.from({ length: 24 }, (_, i) => {
      const from = Date.now() - (24 - i) * HOUR_MS;
      const inHour = mine.filter((r) => r.createdAt.getTime() >= from && r.createdAt.getTime() < from + HOUR_MS);
      return { ok: ok(inHour), failed: inHour.length - ok(inHour) };
    });
    const lastError = [...mine].reverse().find((r) => GATEWAY_ERRORS.includes(r.failureCode));

    let health = "healthy";
    if (p.status !== "active") health = p.status === "maintenance" ? "paused" : "off";
    else if (!mine.length) health = "quiet";
    else if (lastHour.length >= 3 && errors(lastHour) / lastHour.length >= 0.5) health = "down";
    else if ((mine.length >= 5 && errors(mine) / mine.length >= 0.2) || (mine.length >= 10 && ok(mine) / mine.length < 0.5)) health = "degraded";

    return {
      code: p.code,
      name: p.name,
      logo: p.logo,
      connector: p.connector,
      status: p.status,
      health,
      payments24h: mine.length,
      successRate24h: rate(ok(mine), mine),
      successRate1h: rate(ok(lastHour), lastHour),
      gatewayErrors24h: errors(mine),
      avgResponseMs: durations.find((d) => d.provider === p.code)?.avg_ms ?? null,
      lastError: lastError ? { code: lastError.failureCode, message: lastError.failureMessage, at: lastError.createdAt } : null,
      hours,
    };
  });
};

// GET /admin/gateways-health?mode=live
export const getGatewayHealth = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  res.status(200).json({ mode, data: await healthOf(mode), checkedAt: new Date() });
});

// ─────────── Alerts (the bell) ───────────

// GET /admin/alerts — what needs someone, for this staff member's role.
export const getAlerts = asyncHandler(async (req, res) => {
  const role = req.user.role;
  const is = (...roles) => role === "super_admin" || roles.includes(role);

  const [kyb, oldestKyb, payouts, oldestPayout, refunds, adjustments, messages, health] = await Promise.all([
    prisma.merchant.count({ where: { kybStatus: "submitted" } }),
    prisma.merchant.findFirst({ where: { kybStatus: "submitted" }, orderBy: { updatedAt: "asc" }, select: { updatedAt: true } }),
    prisma.payout.count({ where: { status: "requested" } }),
    prisma.payout.findFirst({ where: { status: "requested" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.refund.count({ where: { status: "pending_approval", NOT: { requestedBy: req.user.id } } }),
    prisma.balanceAdjustment.count({ where: { status: "pending_approval", NOT: { requestedBy: req.user.id } } }),
    prisma.contactMessage.count({ where: { status: "new" } }),
    healthOf("live"),
  ]);

  const alerts = [
    ...health
      .filter((g) => g.health === "down" || g.health === "degraded")
      .map((g) => ({ id: `gateway:${g.code}`, tone: g.health === "down" ? "red" : "amber", title: `${g.name} is ${g.health === "down" ? "failing" : "unstable"}`, body: `${g.gatewayErrors24h} gateway errors in 24 hours · ${g.successRate24h ?? 0}% succeeded`, href: "/admin/gateways/health", at: g.lastError?.at ?? null })),
    ...(is("finance") && refunds + adjustments ? [{ id: "approvals", tone: "amber", title: `${refunds + adjustments} waiting for your approval`, body: [refunds && `${refunds} refund${refunds > 1 ? "s" : ""}`, adjustments && `${adjustments} balance change${adjustments > 1 ? "s" : ""}`].filter(Boolean).join(" · "), href: "/admin/approvals", at: null }] : []),
    ...(is("compliance") && kyb ? [{ id: "kyb", tone: "blue", title: `${kyb} business${kyb > 1 ? "es" : ""} to review`, body: "Verification documents were submitted.", href: "/admin/review", at: oldestKyb?.updatedAt ?? null }] : []),
    ...(is("finance") && payouts ? [{ id: "payouts", tone: "blue", title: `${payouts} payout${payouts > 1 ? "s" : ""} to send`, body: "Businesses are waiting for their money.", href: "/admin/payouts?status=requested", at: oldestPayout?.createdAt ?? null }] : []),
    ...(messages ? [{ id: "messages", tone: "gray", title: `${messages} new message${messages > 1 ? "s" : ""}`, body: "From the website's contact form.", href: "/admin/messages", at: null }] : []),
  ];

  res.status(200).json({ alerts });
});

// ─────────── Blocklist ───────────

// GET /admin/blocklist
export const getBlocklist = asyncHandler(async (req, res) => {
  const rows = await prisma.blockedValue.findMany({ orderBy: { createdAt: "desc" } });
  res.status(200).json({ data: rows.map(({ valueHash, ...r }) => r) });
});

// POST /admin/blocklist { kind, value, note? }
export const addBlock = asyncHandler(async (req, res) => {
  const { kind, value, note } = req.body;
  const prepared = prepare(kind, value);
  if (!prepared) {
    res.status(400);
    throw new Error({ phone: "Enter the phone number with its country code, like +252 61 234 5678", email: "Enter a valid email", ip: "Enter a valid IP address" }[kind]);
  }
  const row = await prisma.blockedValue.upsert({
    where: { kind_valueHash: { kind, valueHash: prepared.valueHash } },
    create: { kind, ...prepared, note: note ?? null, createdByName: req.user.fullName },
    update: { note: note ?? null },
  });
  await audit(req, { action: "blocklist.added", target: row.id, details: { kind, label: row.label, note } });
  const { valueHash, ...shown } = row;
  res.status(201).json(shown);
});

// DELETE /admin/blocklist/:id
export const removeBlock = asyncHandler(async (req, res) => {
  const row = await prisma.blockedValue.findUnique({ where: { id: req.params.id } });
  if (!row) {
    res.status(404);
    throw new Error("Not on the blocklist");
  }
  await prisma.blockedValue.delete({ where: { id: row.id } });
  await audit(req, { action: "blocklist.removed", target: row.id, details: { kind: row.kind, label: row.label } });
  res.status(200).json({ message: "Unblocked" });
});

// ─────────── Refunds, balance adjustments and approvals (finance) ───────────

// POST /admin/transactions/:id/refunds { amount?, reason } — no amount = everything left
export const createRefund = asyncHandler(async (req, res) => {
  const refund = await requestRefund({ transactionId: req.params.id, amount: req.body.amount, reason: req.body.reason, staff: req.user });
  await audit(req, { action: refund.status === "pending_approval" ? "refund.requested" : "refund.created", merchantId: refund.merchantId, target: refund.transactionId, details: { refundId: refund.id, amount: Number(refund.amount), currency: refund.currency, reason: refund.reason, status: refund.status } });
  res.status(201).json(toRefund(refund));
});

// GET /admin/merchants/:id/balance — available balance per mode and currency, and its adjustments.
export const getMerchantBalance = asyncHandler(async (req, res) => {
  const [test, live, adjustments] = await Promise.all([
    balancesFor(req.params.id, "test"),
    balancesFor(req.params.id, "live"),
    prisma.balanceAdjustment.findMany({ where: { merchantId: req.params.id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const list = (m) => [...m].map(([currency, available]) => ({ currency, available }));
  res.status(200).json({ test: list(test), live: list(live), adjustments: adjustments.map(toAdjustment) });
});

// POST /admin/merchants/:id/adjustments { mode, currency, amount (+ adds, - takes), reason }
export const createAdjustment = asyncHandler(async (req, res) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: req.params.id } });
  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }
  const adj = await requestAdjustment({ merchantId: merchant.id, ...req.body, staff: req.user });
  await audit(req, { action: adj.status === "applied" ? "adjustment.applied" : "adjustment.requested", merchantId: merchant.id, target: adj.id, details: { mode: adj.mode, currency: adj.currency, amount: Number(adj.amount), reason: adj.reason } });
  res.status(201).json(toAdjustment(adj));
});

// GET /admin/approvals — what waits for a second staff member, and the last decisions.
export const getApprovals = asyncHandler(async (req, res) => {
  const include = { merchant: { select: { id: true, legalName: true, tradingName: true } } };
  const [refunds, adjustments] = await Promise.all([
    prisma.refund.findMany({ include: { ...include, transaction: { select: { amount: true, method: true, customerPhone: true } } }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.balanceAdjustment.findMany({ include, orderBy: { createdAt: "desc" }, take: 60 }),
  ]);
  const rows = [
    ...refunds.map((r) => ({ kind: "refund", ...toRefund(r), mode: r.mode, requestedById: r.requestedBy, merchant: { id: r.merchant.id, name: name(r.merchant) }, payment: { amount: Number(r.transaction.amount), method: r.transaction.method, phone: r.transaction.customerPhone } })),
    ...adjustments.map((a) => ({ kind: "adjustment", ...toAdjustment(a), requestedById: a.requestedBy, merchant: { id: a.merchant.id, name: name(a.merchant) } })),
  ].sort((a, b) => b.createdAt - a.createdAt);
  res.status(200).json({ waiting: rows.filter((r) => r.status === "pending_approval"), done: rows.filter((r) => r.status !== "pending_approval").slice(0, 40) });
});

// POST /admin/approvals/:kind/:id { approve } — someone other than the requester decides.
export const decideApproval = asyncHandler(async (req, res) => {
  const { kind, id } = req.params;
  if (kind !== "refund" && kind !== "adjustment") {
    res.status(404);
    throw new Error("Unknown approval");
  }
  const row = await decide({ kind, id, approve: req.body.approve === true, staff: req.user });
  await audit(req, {
    action: `${kind}.${req.body.approve === true ? "approved" : "rejected"}`,
    merchantId: row.merchantId,
    target: kind === "refund" ? row.transactionId : row.id,
    details: { id: row.id, amount: Number(row.amount), currency: row.currency, status: row.status },
  });
  res.status(200).json(kind === "refund" ? toRefund(row) : toAdjustment(row));
});
