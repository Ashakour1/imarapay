import prisma from "../../db/prisma.js";
import { getConnector } from "../../gateways/index.js";

// How a pending payment ends. Three ways:
//   - the gateway's answer to startPayment (start.js)
//   - a status check: settleTransaction (sandbox answers, or the deadline passes)
//   - a webhook from the gateway: applyGatewayEvent

const EXPIRED = { status: "expired", failureCode: "expired", failureMessage: "The customer didn't approve the payment in time." };

/** A gateway Result → the columns to change on the payment. */
export const toChange = (result) =>
  result.status === "succeeded"
    ? { status: "succeeded", succeededAt: new Date() }
    : { status: "failed", failureCode: result.failureCode ?? "declined", failureMessage: result.failureMessage ?? "The payment was declined." };

/**
 * Moves a payment to its outcome, once. It only moves from one of the `from` statuses, so two
 * answers arriving together (a status check and a webhook) can't both apply. Returns true if it moved.
 * `log` adds a line to the payment's gateway history.
 */
export async function finishTransaction(txn, change, { from = ["pending"], log = null, providerRef = null } = {}) {
  const moved = await prisma.transaction.updateMany({
    where: { id: txn.id, status: { in: from } },
    data: { ...change, ...(providerRef ? { providerRef } : {}), ...(change.status === "succeeded" ? { failureCode: null, failureMessage: null } : {}) },
  });
  const didMove = moved.count === 1;

  if (log) {
    await prisma.transactionAttempt.create({
      data: { transactionId: txn.id, provider: txn.method, action: log.action, request: log.request ?? {}, response: log.response ?? {}, outcome: didMove ? change.status : `ignored:${change.status}` },
    });
  }
  if (didMove && change.status === "succeeded" && txn.checkoutSessionId) {
    await prisma.checkoutSession.updateMany({ where: { id: txn.checkoutSessionId, status: { in: ["open", "expired"] } }, data: { status: "paid", paidAt: new Date() } });
  }
  return didMove;
}

/** Finishes a pending payment if its answer is due. Safe to call often (every status check does). */
export async function settleTransaction(txn) {
  if (!txn || txn.status !== "pending") return txn;

  let change = null;
  let response = {};

  // Only the sandbox answers status checks; real gateways answer by webhook.
  const connector = getConnector(txn.connector ?? (txn.mode === "test" ? "sandbox" : ""));
  if (connector?.testOnly) {
    const outcome = await connector.checkStatus({ txn });
    if (outcome) {
      change = toChange(outcome);
      response = { sandbox: true, status: change.status, ...(change.failureCode ? { code: change.failureCode } : {}) };
    }
  }

  if (!change && Date.now() >= txn.expiresAt.getTime()) {
    change = EXPIRED;
    response = { status: "expired", code: "expired" };
  }
  if (!change) return txn;

  await finishTransaction(txn, change, { log: { action: "status_check", response } });
  return prisma.transaction.findUnique({ where: { id: txn.id } });
}

/** Settles the pending payments a list is about to show. */
export async function settlePending(where) {
  const pending = await prisma.transaction.findMany({ where: { ...where, status: "pending" }, take: 50 });
  await Promise.all(pending.map(settleTransaction));
}

/**
 * Applies a gateway's webhook (already checked and translated by its connector) to our payment.
 * Returns the outcome for the event log: "applied", "ignored" (already final), "unknown_payment",
 * "amount_mismatch" or "recorded" (not about a payment, e.g. a refund notice).
 */
export async function applyGatewayEvent(connectorCode, ev) {
  if (ev.kind !== "payment") return { outcome: "recorded" };

  const txn = ev.paymentId ? await prisma.transaction.findUnique({ where: { id: ev.paymentId } }) : null;
  if (!txn || txn.connector !== connectorCode) return { outcome: "unknown_payment" };

  const log = { action: "callback", response: ev.payload };

  if (ev.status === "failed") {
    const moved = await finishTransaction(txn, toChange({ status: "failed", ...ev.failure }), { log, providerRef: ev.providerRef });
    return { outcome: moved ? "applied" : "ignored", transactionId: txn.id };
  }

  // Never mark a payment paid for a different amount than the customer was asked for.
  if (ev.currency !== txn.currency || ev.amount !== Number(txn.amount)) {
    await prisma.transactionAttempt.create({ data: { transactionId: txn.id, provider: txn.method, action: "callback", response: ev.payload, outcome: "amount_mismatch" } });
    return { outcome: "amount_mismatch", transactionId: txn.id };
  }

  // An approval can arrive after we stopped waiting; the money moved, so it counts.
  const moved = await finishTransaction(txn, { status: "succeeded", succeededAt: new Date() }, { from: ["pending", "expired"], log, providerRef: ev.providerRef });
  return { outcome: moved ? "applied" : "ignored", transactionId: txn.id };
}
