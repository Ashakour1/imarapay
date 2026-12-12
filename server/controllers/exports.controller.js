import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { settlePending } from "../services/payments.service.js";
import { ledgerFor } from "../services/payout.service.js";
import { toMajor } from "../utils/money.js";
import { INTEGRATIONS } from "../validators/merchant.validator.js";

// CSV downloads for the dashboard and the admin console. UTF-8 with a BOM so Excel shows names in any script.

const MAX_ROWS = 50000;
const modeOf = (req) => (req.query.mode === "live" ? "live" : "test");

// One cell. Quotes when needed, and a leading ' on anything a spreadsheet would run as a formula.
const cell = (v) => {
  let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const sendCsv = (res, name, header, rows) => {
  const body = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.status(200).send(`﻿${body}\r\n`);
};

// ?from=2026-11-01&to=2026-11-30 → createdAt filter (UTC, both days included). Bad or missing dates are ignored.
const dateRange = (q) => {
  const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s ?? "")) && !isNaN(Date.parse(`${s}T00:00:00Z`)) ? Date.parse(`${s}T00:00:00Z`) : null);
  const [from, to] = [day(q.from), day(q.to)];
  if (from === null && to === null) return {};
  return { createdAt: { ...(from !== null ? { gte: new Date(from) } : {}), ...(to !== null ? { lt: new Date(to + 86400000) } : {}) } };
};

const TXN_HEADER = ["Transaction ID", "Created (UTC)", "Status", "Integration", "Method", "Currency", "Amount", "Fee", "Net", "Refunded", "Customer phone", "Reference", "Description", "Failure reason"];
const txnRow = (t) => [
  t.id,
  t.createdAt,
  t.status,
  INTEGRATIONS[t.integration] ?? t.integration,
  t.provider?.name ?? t.method,
  t.currency,
  toMajor(t.amount, t.currency),
  toMajor(t.feeAmount, t.currency),
  toMajor(t.netAmount, t.currency),
  toMajor(t.amountRefunded, t.currency),
  t.customerPhone,
  t.reference,
  t.description,
  t.failureMessage,
];

// GET /panel/exports/transactions?mode=test&from=&to=
export const exportTransactionsPanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  await settlePending({ merchantId: req.merchant.id, mode });
  const rows = await prisma.transaction.findMany({
    where: { merchantId: req.merchant.id, mode, ...dateRange(req.query) },
    include: { provider: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });
  sendCsv(res, `imarapay-transactions-${mode}`, TXN_HEADER, rows.map(txnRow));
});

// GET /panel/exports/balance?mode=test — the full balance history.
export const exportBalancePanel = asyncHandler(async (req, res) => {
  const mode = modeOf(req);
  await settlePending({ merchantId: req.merchant.id, mode });
  const ledger = await ledgerFor(req.merchant.id, mode);
  const KINDS = { payment: "Payment, after fee", refund: "Refund", payout: "Payout", adjustment: "Adjustment by ImaraPay" };
  sendCsv(
    res,
    `imarapay-balance-${mode}`,
    ["Date (UTC)", "Type", "Reference", "Description", "Currency", "Amount"],
    ledger.slice(0, MAX_ROWS).map((l) => [l.created_at, KINDS[l.kind], l.reference_id, l.description, l.currency, toMajor(l.amount, l.currency)]),
  );
});

// GET /admin/exports/transactions?mode=&status= — every business (finance).
export const exportTransactionsAdmin = asyncHandler(async (req, res) => {
  const { mode, status } = req.query;
  const where = { ...(mode === "live" || mode === "test" ? { mode } : {}), ...(status ? { status: String(status) } : {}), ...dateRange(req.query) };
  await settlePending(where);
  const rows = await prisma.transaction.findMany({
    where,
    include: { provider: { select: { name: true } }, merchant: { select: { legalName: true, tradingName: true } } },
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });
  sendCsv(
    res,
    "imarapay-transactions-all",
    ["Business", "Mode", ...TXN_HEADER, "Provider cost"],
    rows.map((t) => [t.merchant.tradingName || t.merchant.legalName, t.mode, ...txnRow(t), toMajor(t.providerCost, t.currency)]),
  );
});
