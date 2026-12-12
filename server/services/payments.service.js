import prisma from "../db/prisma.js";
import { newId } from "../utils/ids.js";
import { hashPhone, maskPhone, normalizePhone } from "../utils/phone.js";
import { decryptJson, encryptJson } from "../utils/secrets.js";
import { toMajor } from "../utils/money.js";
import { effectiveLimits, quote } from "./pricing.service.js";
import { riskFlagsFor, startOfTodayUtc } from "./risk.service.js";
import sandbox from "../gateways/sandbox.js";
import waafipay from "../gateways/waafipay.js";
import { emitEvent } from "./webhooks.service.js";
import { BLOCKED_MESSAGE, blockedBy } from "./blocklist.service.js";
import { sendReceipt } from "./notify.service.js";

export const GATEWAYS = { sandbox, waafipay };

const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, publicCode: code });
};

export const startPayment = async ({ merchant, mode, method, amount, currency, phone, source, integration = null, apiKeyId = null, reference = null, description = null, metadata = {}, customer = {}, checkoutSessionId = null, card = null, ip = null }) => {

  // 1. Check
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) fail(400, "invalid_phone", "Enter the phone number with the country code, like +252 61 234 5678.");

  if (merchant.status === "closed") fail(403, "account_closed", "This business account is closed.");
  if (mode === "live" && merchant.status !== "active") fail(403, "account_inactive", "This business isn't active for live payments yet.");
  if (await blockedBy({ phone: cleanPhone, email: customer.email, ip })) fail(403, "blocked", BLOCKED_MESSAGE); // Admin › Blocklist

  const provider = await prisma.provider.findFirst({
    where: { code: method, status: "active", currencies: { has: currency }, ...(mode === "live" ? { liveEnabled: true } : { testEnabled: true }) },
  });
  if (!provider) fail(400, "method_unavailable", `This payment method isn't available for ${currency} right now.`);

  // if (amount < Number(provider.minAmount)) fail(400, "amount_too_small", `${provider.name} payments must be at least ${toMajor(provider.minAmount, currency)} ${currency}.`);
  // if (provider.maxAmount !== null && amount > Number(provider.maxAmount)) fail(400, "amount_too_large", `${provider.name} payments can be at most ${toMajor(provider.maxAmount, currency)} ${currency}.`);

  const limits = await effectiveLimits({ merchantId: merchant.id, currency });
  const used = async (since) => {
    const r = await prisma.transaction.aggregate({
      where: { merchantId: merchant.id, mode, currency, status: { in: ["pending", "succeeded"] }, createdAt: { gte: since } },
      _sum: { amount: true },
      _count: true,
    });
    return { amount: Number(r._sum.amount ?? 0), count: r._count };
  };

  if (limits.maxPerTransaction !== null && amount > Number(limits.maxPerTransaction)) fail(400, "limit_exceeded", "This payment is larger than the business's limit per payment.");

  if (limits.maxDailyVolume !== null || limits.maxDailyCount !== null) {
    const today = await used(startOfTodayUtc());
    if (limits.maxDailyVolume !== null && today.amount + amount > Number(limits.maxDailyVolume)) fail(400, "limit_exceeded", "This payment would go over the business's daily limit.");
    if (limits.maxDailyCount !== null && today.count + 1 > limits.maxDailyCount) fail(400, "limit_exceeded", "The business has reached its number of payments for today.");
  }

  if (limits.maxMonthlyVolume !== null) {
    const firstOfMonth = startOfTodayUtc();
    firstOfMonth.setUTCDate(1);
    const month = await used(firstOfMonth);
    if (month.amount + amount > Number(limits.maxMonthlyVolume)) fail(400, "limit_exceeded", "This payment would go over the business's monthly limit for its plan.");
  }

  // 2. Pick the gateway: saved keys → real gateway, test without keys → sandbox, live without keys → refuse
  let gateway = sandbox;
  let credentials = {};
  const real = Object.hasOwn(GATEWAYS, provider.connector) ? GATEWAYS[provider.connector] : null;
  const account = real && !real.testOnly ? await prisma.providerAccount.findUnique({ where: { providerCode_mode: { providerCode: provider.code, mode } } }) : null;

  if (account?.credentialsEnc) {
    gateway = real;
    credentials = decryptJson(account.credentialsEnc);
  } else if (mode === "live") {
    fail(503, "provider_not_connected", `Live payments through ${provider.name} aren't connected yet. Use a test key.`);
  }

  // 3. Save the customer and the payment
  const phoneHash = hashPhone(merchant.id, cleanPhone);
  let savedCustomer = await prisma.customer.findFirst({ where: { merchantId: merchant.id, mode, phoneHash } });
  if (!savedCustomer) {
    savedCustomer = await prisma.customer.create({
      data: { id: newId("cus"), merchantId: merchant.id, mode, name: customer.name ?? null, email: customer.email ?? null, phoneMasked: maskPhone(cleanPhone), phoneEnc: encryptJson({ phone: cleanPhone }), phoneHash },
    });
  } else if ((customer.name && !savedCustomer.name) || (customer.email && !savedCustomer.email)) {
    savedCustomer = await prisma.customer.update({ where: { id: savedCustomer.id }, data: { name: savedCustomer.name ?? customer.name, email: savedCustomer.email ?? customer.email } });
  }

  const fees = await quote({ merchantId: merchant.id, method, currency, amount });
  if (fees.net <= 0) fail(400, "amount_too_small", `This payment is too small: the fees are ${toMajor(fees.fee, currency)} ${currency}.`);
  const riskFlags = await riskFlagsFor({ merchantId: merchant.id, mode, currency, amount, phoneHash });

  const txn = await prisma.transaction.create({
    data: {
      id: newId("txn"),
      merchantId: merchant.id,
      customerId: savedCustomer.id,
      mode,
      source,
      integration,
      apiKeyId,
      checkoutSessionId,
      amount,
      currency,
      method,
      status: "pending",
      feeAmount: fees.fee,
      providerCost: fees.providerCost,
      netAmount: fees.net,
      customerPhone: maskPhone(cleanPhone),
      customerPhoneEnc: encryptJson({ phone: cleanPhone }),
      customerPhoneHash: phoneHash,
      cardBrand: card?.brand ?? null,
      cardLast4: card?.last4 ?? null,
      riskFlags,
      reference,
      description,
      metadata,
      connector: gateway.code,
      expiresAt: new Date(Date.now() + 3 * 60 * 1000),
    },
  });

  // 4. Send to the gateway and wait for its answer (the customer types their PIN)
  const send = async () => {
    const startedAt = Date.now();
    let answer;
    try {
      answer = await gateway.startPayment({ txn, phone: cleanPhone, credentials, env: mode === "live" ? "production" : "sandbox", description });
    } catch (err) {
      answer = { status: "failed", failureCode: "gateway_error", failureMessage: "The payment couldn't be processed right now. Try again later.", response: { error: err.message } };
    }

    if (answer.providerRef) await prisma.transaction.updateMany({ where: { id: txn.id, providerRef: null }, data: { providerRef: answer.providerRef } });
    if (answer.status === "succeeded") await moveTo(txn, "succeeded");
    if (answer.status === "failed") await moveTo(txn, "failed", { failure: answer });

    await prisma.transactionAttempt.create({
      data: {
        transactionId: txn.id,
        provider: provider.code,
        action: "initiate",
        request: answer.request ?? { amount, currency, phone: txn.customerPhone },
        response: answer.response ?? {},
        outcome: answer.status === "pending" ? "sent" : answer.status,
        durationMs: Date.now() - startedAt,
      },
    });
  };

  await send();
  return prisma.transaction.findUnique({ where: { id: txn.id } });
};

// Changes a payment's status only once, so a webhook and a status check can't both change it.
const moveTo = async (txn, status, { from = ["pending"], failure = {}, providerRef = null, log = null } = {}) => {
  const data = { status };
  if (status === "succeeded") Object.assign(data, { succeededAt: new Date(), failureCode: null, failureMessage: null });
  if (status === "failed") Object.assign(data, { failureCode: failure.failureCode ?? "declined", failureMessage: failure.failureMessage ?? "The payment was declined." });
  if (status === "expired") Object.assign(data, { failureCode: "expired", failureMessage: "The customer didn't approve the payment in time." });
  if (providerRef) data.providerRef = providerRef;

  const result = await prisma.transaction.updateMany({ where: { id: txn.id, status: { in: from } }, data });
  const moved = result.count === 1;

  // A paid payment closes its hosted checkout page (a late approval too: the money moved).
  if (moved && status === "succeeded" && txn.checkoutSessionId) {
    await prisma.checkoutSession.updateMany({ where: { id: txn.checkoutSessionId, status: { in: ["open", "expired"] } }, data: { status: "paid", paidAt: new Date() } });
  }

  if (log) {
    await prisma.transactionAttempt.create({
      data: { transactionId: txn.id, provider: txn.method, action: log.action, response: log.response ?? {}, outcome: moved ? status : `ignored:${status}` },
    });
  }

  // Tell the business's server (webhooks) and, for a paid one, email the customer a receipt.
  if (moved) {
    const fresh = await prisma.transaction.findUnique({ where: { id: txn.id }, include: { merchant: true, customer: true, checkoutSession: true } });
    await emitEvent({ merchantId: txn.merchantId, mode: txn.mode, type: `transaction.${status}`, object: inDollars(toTransaction(fresh)) });
    if (status === "succeeded") await sendReceipt(fresh);
  }
  return moved;
};

// Finishes a pending payment if the sandbox has answered or the time ran out.
export const settleTransaction = async (txn) => {
  if (!txn || txn.status !== "pending") return txn;

  const gateway = GATEWAYS[txn.connector ?? (txn.mode === "test" ? "sandbox" : "")];
  const answer = gateway?.testOnly ? await gateway.checkStatus({ txn }) : null;

  if (answer?.status === "succeeded") {
    await moveTo(txn, "succeeded", { log: { action: "status_check", response: { sandbox: true, status: "succeeded" } } });
  } else if (answer?.status === "failed") {
    await moveTo(txn, "failed", { failure: answer, log: { action: "status_check", response: { sandbox: true, status: "failed", code: answer.failureCode } } });
  } else if (Date.now() >= txn.expiresAt.getTime()) {
    await moveTo(txn, "expired", { log: { action: "status_check", response: { status: "expired", code: "expired" } } });
  } else {
    return txn;
  }
  return prisma.transaction.findUnique({ where: { id: txn.id } });
};

export const settlePending = async (where) => {
  const pending = await prisma.transaction.findMany({ where: { ...where, status: "pending" }, take: 50 });
  await Promise.all(pending.map(settleTransaction));
};

// A webhook from a gateway (already checked by gateways/<name>.js).
export const applyGatewayEvent = async (gatewayCode, event) => {
  if (event.kind !== "payment") return { outcome: "recorded" };

  const txn = event.paymentId ? await prisma.transaction.findUnique({ where: { id: event.paymentId } }) : null;
  if (!txn || txn.connector !== gatewayCode) return { outcome: "unknown_payment" };
  // Test keys can't finish a live payment, and one method's keys can't finish another's.
  if (event.account && (event.account.mode !== txn.mode || event.account.providerCode !== txn.method)) return { outcome: "unknown_payment" };

  const log = { action: "callback", response: event.payload };

  if (event.status === "failed") {
    const moved = await moveTo(txn, "failed", { failure: event.failure ?? {}, providerRef: event.providerRef, log });
    return { outcome: moved ? "applied" : "ignored", transactionId: txn.id };
  }

  // Never mark a payment paid for a different amount.
  if (event.currency !== txn.currency || event.amount !== Number(txn.amount)) {
    await prisma.transactionAttempt.create({ data: { transactionId: txn.id, provider: txn.method, action: "callback", response: event.payload, outcome: "amount_mismatch" } });
    return { outcome: "amount_mismatch", transactionId: txn.id };
  }

  // A late approval still counts: the money moved.
  const moved = await moveTo(txn, "succeeded", { from: ["pending", "expired"], providerRef: event.providerRef, log });
  return { outcome: moved ? "applied" : "ignored", transactionId: txn.id };
};

// The customer's tries on the same checkout, and a timeline of everything that happened to this payment.
// `internal` (ImaraPay staff) adds the raw gateway request and response, and who on the team did what.
export const paymentHistory = async (t, { internal = false } = {}) => {
  const [tries, calls, staff] = await Promise.all([
    t.checkoutSessionId ? prisma.transaction.findMany({ where: { checkoutSessionId: t.checkoutSessionId }, orderBy: { createdAt: "asc" } }) : [t],
    prisma.transactionAttempt.findMany({ where: { transactionId: t.id }, orderBy: { createdAt: "asc" } }),
    prisma.auditLog.findMany({ where: { target: t.id }, orderBy: { createdAt: "asc" } }),
  ]);

  // The end (paid, failed…) goes right after the step that caused it: the gateway call, or staff cancelling it.
  const stamped = { succeeded: t.succeededAt, failed: t.updatedAt, expired: t.updatedAt, cancelled: t.updatedAt }[t.status];
  const cause = t.status === "cancelled" ? staff.at(-1) : calls.findLast((a) => a.outcome === t.status);
  const end = stamped && new Date(Math.max(new Date(stamped), cause ? new Date(cause.createdAt) : 0));
  const logs = [
    { at: t.createdAt, event: "created", outcome: "created" },
    ...calls.map((a) => ({
      at: a.createdAt,
      event: a.action,
      outcome: a.outcome,
      durationMs: a.durationMs,
      ...(internal ? { request: a.request, response: a.response } : {}),
    })),
    ...staff.map((s) => ({ at: s.createdAt, event: "staff", outcome: s.action, by: internal ? (s.actorName ?? "System") : "ImaraPay", note: s.details?.reason ?? null })),
    ...(end ? [{ at: end, event: t.status, outcome: t.status, note: t.failureMessage }] : []),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));

  return {
    tries: tries.map((x, i) => ({
      id: x.id,
      number: i + 1,
      method: x.method,
      status: x.status,
      amount: Number(x.amount),
      currency: x.currency,
      customerPhone: x.customerPhone,
      card: x.cardLast4 ? { brand: x.cardBrand, last4: x.cardLast4 } : null,
      failure: x.failureCode ? { code: x.failureCode, message: x.failureMessage } : null,
      createdAt: x.createdAt,
    })),
    logs,
  };
};

export const listTransactions = async (where, query) => {
  const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);

  if (query.starting_after) {
    const last = await prisma.transaction.findFirst({ where: { ...where, id: String(query.starting_after) } });
    if (last) where = { ...where, createdAt: { lt: last.createdAt } };
  }

  const rows = await prisma.transaction.findMany({ where, orderBy: { createdAt: "desc" }, take: limit + 1 });
  return { data: rows.slice(0, limit).map((t) => toTransaction(t)), hasMore: rows.length > limit };
};

// The API and webhooks show money in dollars (0.1 = 10 cents); we store cents.
export const inDollars = (shown) => {
  for (const field of ["amount", "fee", "net", "amountRefunded"]) if (typeof shown[field] === "number") shown[field] = Number(toMajor(shown[field], shown.currency));
  return shown;
};

export const toTransaction = (t, { internal = false } = {}) => {
  const shown = {
    id: t.id,
    object: "transaction",
    mode: t.mode,
    source: t.source,
    integration: t.integration,
    amount: Number(t.amount),
    currency: t.currency,
    method: t.method,
    status: t.status,
    fee: Number(t.feeAmount),
    net: Number(t.netAmount),
    amountRefunded: Number(t.amountRefunded),
    customer: { id: t.customerId, phone: t.customerPhone },
    card: t.cardLast4 ? { brand: t.cardBrand, last4: t.cardLast4 } : null,
    reference: t.reference,
    description: t.description,
    metadata: t.metadata ?? {},
    failure: t.failureCode ? { code: t.failureCode, message: t.failureMessage } : null,
    providerReference: t.providerRef,
    riskFlags: t.riskFlags ?? [],
    createdAt: t.createdAt,
    succeededAt: t.succeededAt,
    expiresAt: t.expiresAt,
  };
  if (internal) shown.internal = { providerCost: Number(t.providerCost), profit: Number(t.feeAmount) - Number(t.providerCost) }; // admin only
  return shown;
};
