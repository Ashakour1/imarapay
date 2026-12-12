import prisma from "../db/prisma.js";
import { newId } from "../utils/ids.js";
import { GATEWAYS, inDollars, toTransaction } from "./payments.service.js";
import { balancesFor } from "./payout.service.js";
import { getSettings } from "./settings.service.js";
import { emitEvent } from "./webhooks.service.js";
import { sendRefundReceipt } from "./notify.service.js";

// Staff money actions: refunding a payment and adding to or taking from a business's balance.
// Above the limit in Admin › Settings › Payments, a second staff member must approve before anything happens.

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

const needsApproval = async (amount, currency) => {
  const limit = (await getSettings()).payments.approvalAbove?.[currency];
  return limit === undefined || Math.abs(amount) > limit;
};

// What is still free to refund: the amount, minus what was refunded, minus refunds waiting for approval.
const refundable = async (t) => {
  const waiting = await prisma.refund.aggregate({ where: { transactionId: t.id, status: "pending_approval" }, _sum: { amount: true } });
  return Number(t.amount) - Number(t.amountRefunded) - Number(waiting._sum.amount ?? 0);
};

// ─────────── Refunds ───────────

export const requestRefund = async ({ transactionId, amount, reason, staff }) => {
  const t = await prisma.transaction.findUnique({ where: { id: transactionId } });
  if (!t) fail(404, "Transaction not found");
  if (!["succeeded", "partially_refunded"].includes(t.status)) fail(400, "Only a paid payment can be refunded");
  const amt = amount ?? (await refundable(t));
  if (amt <= 0 || amt > (await refundable(t))) fail(400, "That's more than what's left to refund on this payment");

  const refund = await prisma.refund.create({
    data: { id: newId("re"), transactionId: t.id, merchantId: t.merchantId, mode: t.mode, amount: amt, currency: t.currency, reason, requestedBy: staff.id, requestedByName: staff.fullName },
  });
  return (await needsApproval(amt, t.currency)) ? refund : executeRefund(refund);
};

// Takes the amount off the payment first (so two refunds can't both pass), then asks the gateway.
// If the gateway says no, the amount goes back on the payment.
const executeRefund = async (refund) => {
  const amt = Number(refund.amount);
  const taken = await prisma.$executeRaw`
    update transactions set amount_refunded = amount_refunded + ${amt},
      status = (case when amount_refunded + ${amt} >= amount then 'refunded' else 'partially_refunded' end)::transaction_status,
      updated_at = now()
    where id = ${refund.transactionId} and status in ('succeeded', 'partially_refunded') and amount_refunded + ${amt} <= amount`;
  if (!taken) return prisma.refund.update({ where: { id: refund.id }, data: { status: "failed", failureMessage: "The payment was already refunded", decidedAt: new Date() } });

  const t = await prisma.transaction.findUnique({ where: { id: refund.transactionId }, include: { merchant: true, customer: true, checkoutSession: true } });
  const gateway = GATEWAYS[t.connector];
  let answer = { status: "succeeded", manual: true }; // no refund API: staff send the money back at the operator
  if (gateway?.refund) {
    const startedAt = Date.now();
    try {
      answer = await gateway.refund({ txn: t, amount: amt });
    } catch (err) {
      answer = { status: "failed", failureMessage: err.message };
    }
    await prisma.transactionAttempt.create({
      data: { transactionId: t.id, provider: t.method, action: "refund", request: { amount: amt, currency: t.currency }, response: answer, outcome: answer.status, durationMs: Date.now() - startedAt },
    });
  }

  if (answer.status !== "succeeded") {
    await prisma.$executeRaw`
      update transactions set amount_refunded = amount_refunded - ${amt},
        status = (case when amount_refunded - ${amt} = 0 then 'succeeded' else 'partially_refunded' end)::transaction_status, updated_at = now()
      where id = ${t.id}`;
    return prisma.refund.update({ where: { id: refund.id }, data: { status: "failed", failureMessage: answer.failureMessage ?? "The gateway refused the refund", decidedAt: new Date() } });
  }

  const done = await prisma.refund.update({ where: { id: refund.id }, data: { status: "succeeded", manual: Boolean(answer.manual), providerRef: answer.providerRef ?? null, decidedAt: new Date() } });
  // Staff names stay inside ImaraPay: the business's server doesn't get them.
  const { requestedBy, approvedBy, ...shown } = inDollars(toRefund(done));
  await emitEvent({ merchantId: t.merchantId, mode: t.mode, type: "refund.succeeded", object: { ...shown, transaction: inDollars(toTransaction(t)) } });
  await sendRefundReceipt(t, done);
  return done;
};

export const toRefund = (r) => ({
  id: r.id,
  object: "refund",
  transactionId: r.transactionId,
  amount: Number(r.amount),
  currency: r.currency,
  status: r.status,
  reason: r.reason,
  manual: r.manual,
  failureMessage: r.failureMessage,
  requestedBy: r.requestedByName,
  approvedBy: r.approvedByName,
  createdAt: r.createdAt,
  decidedAt: r.decidedAt,
});

// ─────────── Balance adjustments ───────────

export const requestAdjustment = async ({ merchantId, mode, currency, amount, reason, staff }) => {
  if (amount < 0 && -amount > ((await balancesFor(merchantId, mode)).get(currency) ?? 0)) fail(400, "That's more than the business's available balance");
  const adj = await prisma.balanceAdjustment.create({
    data: { id: newId("adj"), merchantId, mode, currency, amount, reason, requestedBy: staff.id, requestedByName: staff.fullName },
  });
  if (await needsApproval(amount, currency)) return adj;
  return prisma.balanceAdjustment.update({ where: { id: adj.id }, data: { status: "applied", decidedAt: new Date() } });
};

export const toAdjustment = (a) => ({
  id: a.id,
  mode: a.mode,
  currency: a.currency,
  amount: Number(a.amount),
  reason: a.reason,
  status: a.status,
  requestedBy: a.requestedByName,
  approvedBy: a.approvedByName,
  createdAt: a.createdAt,
  decidedAt: a.decidedAt,
});

// ─────────── The second approval ───────────

const TABLES = { refund: () => prisma.refund, adjustment: () => prisma.balanceAdjustment };

// approve: true runs it; false rejects it. Only someone other than the requester may decide,
// and only one decision can win if two people click at once.
export const decide = async ({ kind, id, approve, staff }) => {
  const table = TABLES[kind]();
  const row = await table.findUnique({ where: { id } });
  if (!row) fail(404, "Not found");
  if (row.status !== "pending_approval") fail(409, "This was already decided");
  if (row.requestedBy === staff.id) fail(403, "Someone else must approve what you asked for");

  const status = !approve ? "rejected" : kind === "refund" ? "pending_approval" : "applied";
  if (approve && kind === "adjustment" && row.amount < 0n && -Number(row.amount) > ((await balancesFor(row.merchantId, row.mode)).get(row.currency) ?? 0)) {
    fail(400, "The business no longer has that much available");
  }
  const { count } = await table.updateMany({
    where: { id, status: "pending_approval", approvedBy: null },
    data: { status, approvedBy: staff.id, approvedByName: staff.fullName, ...(status !== "pending_approval" ? { decidedAt: new Date() } : {}) },
  });
  if (!count) fail(409, "This was already decided");

  const fresh = await table.findUnique({ where: { id } });
  return kind === "refund" && approve ? executeRefund(fresh) : fresh;
};
