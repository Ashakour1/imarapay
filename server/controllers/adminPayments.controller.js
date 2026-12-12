import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { paymentHistory, settlePending, settleTransaction, toTransaction } from "../services/payments.service.js";
import { toRefund } from "../services/refunds.service.js";
import { audit } from "../utils/audit.js";

// Payments across every business, for ImaraPay staff: /admin/transactions.

const withMerchant = (t) => ({ ...toTransaction(t, { internal: true }), merchant: { id: t.merchantId, name: t.merchant ? t.merchant.tradingName || t.merchant.legalName : null } });
const merchantName = { select: { legalName: true, tradingName: true } };

// GET /admin/transactions?mode=live&status=&method=&integration=&merchantId=&q=&limit=50&starting_after=
export const getAllTransactions = asyncHandler(async (req, res) => {
  const { mode, status, method, merchantId, q } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const where = {
    ...(mode === "live" || mode === "test" ? { mode } : {}),
    ...(status ? { status: String(status) } : {}),
    ...(method ? { method: String(method) } : {}),
    ...(req.query.integration ? { integration: String(req.query.integration) } : {}),
    ...(merchantId ? { merchantId: String(merchantId) } : {}),
    ...(q
      ? {
          OR: [
            { id: { contains: String(q) } },
            { reference: { contains: String(q), mode: "insensitive" } },
            { merchant: { legalName: { contains: String(q), mode: "insensitive" } } },
            { merchant: { tradingName: { contains: String(q), mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  await settlePending(where);

  let after = {};
  if (req.query.starting_after) {
    const cursor = await prisma.transaction.findUnique({ where: { id: String(req.query.starting_after) }, select: { createdAt: true } });
    if (cursor) after = { createdAt: { lt: cursor.createdAt } };
  }

  const rows = await prisma.transaction.findMany({ where: { ...where, ...after }, include: { merchant: merchantName }, orderBy: { createdAt: "desc" }, take: limit + 1 });
  res.status(200).json({ data: rows.slice(0, limit).map(withMerchant), hasMore: rows.length > limit });
});

// GET /admin/transactions/:id — with the customer's tries, the full log (raw gateway calls) and ImaraPay's cost and profit.
export const getAnyTransaction = asyncHandler(async (req, res) => {
  const found = await prisma.transaction.findUnique({ where: { id: req.params.id } });
  if (!found) {
    res.status(404);
    throw new Error("Transaction not found");
  }

  await settleTransaction(found);
  const t = await prisma.transaction.findUnique({ where: { id: found.id }, include: { merchant: merchantName, attempts: { orderBy: { createdAt: "asc" } } } });

  res.status(200).json({
    ...withMerchant(t),
    attempts: t.attempts.map((a) => ({ action: a.action, outcome: a.outcome, response: a.response, durationMs: a.durationMs, createdAt: a.createdAt })),
    ...(await paymentHistory(t, { internal: true })),
    refunds: (await prisma.refund.findMany({ where: { transactionId: t.id }, orderBy: { createdAt: "asc" } })).map(toRefund),
    ledger: [], // see GET /panel/balance for the balance history
  });
});

// POST /admin/transactions/:id/cancel { reason } — stops a payment the customer hasn't approved yet.
export const cancelTransaction = asyncHandler(async (req, res) => {
  const reason = String(req.body?.reason ?? "").trim();
  if (reason.length < 3) {
    res.status(400);
    throw new Error("Give a reason");
  }

  const t = await prisma.transaction.findUnique({ where: { id: req.params.id } });
  if (!t) {
    res.status(404);
    throw new Error("Transaction not found");
  }

  const moved = await prisma.transaction.updateMany({
    where: { id: t.id, status: { in: ["created", "pending"] } },
    data: { status: "failed", failureCode: "cancelled", failureMessage: `Cancelled by ImaraPay: ${reason}` },
  });
  if (!moved.count) {
    res.status(400);
    throw new Error("Only a payment that's still waiting for the customer can be cancelled");
  }

  await audit(req, { action: "transaction.cancelled", merchantId: t.merchantId, target: t.id, details: { reason } });
  res.status(200).json({ message: "Payment cancelled" });
});
