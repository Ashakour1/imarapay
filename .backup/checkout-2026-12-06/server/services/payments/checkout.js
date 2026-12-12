import prisma from "../../db/prisma.js";
import { newId } from "../../utils/ids.js";
import { availableMethods } from "./checks.js";
import { PaymentError } from "./errors.js";
import { settleTransaction } from "./finish.js";
import { startPayment } from "./start.js";

// Hosted checkout pages (also used by payment links): the customer picks a method and enters their phone.

const MAX_TRIES_PER_CHECKOUT = 10;

/** Creates a checkout page. */
export async function createCheckoutSession({ merchant, mode, source, apiKeyId = null, createdBy = null, amount, currency, description = null, reference = null, methods = [], successUrl = null, cancelUrl = null, metadata = {}, expiresInMinutes = 60 }) {
  if (merchant.status === "closed") throw new PaymentError(403, "account_closed", "This business account is closed.");

  const available = await availableMethods({ mode, currency, allowed: methods });
  if (methods.length && available.length !== new Set(methods).size) {
    const missing = methods.filter((m) => !available.some((p) => p.code === m));
    throw new PaymentError(400, "method_unavailable", `Not available for ${currency} in ${mode} mode: ${missing.join(", ")}.`);
  }
  if (!available.length) throw new PaymentError(400, "method_unavailable", `No payment method takes ${currency} in ${mode} mode right now.`);

  return prisma.checkoutSession.create({
    data: {
      id: newId("cs", 32),
      merchantId: merchant.id,
      mode,
      source,
      apiKeyId,
      createdBy,
      amount,
      currency,
      description,
      reference,
      methods,
      successUrl,
      cancelUrl,
      metadata,
      expiresAt: new Date(Date.now() + expiresInMinutes * 60 * 1000),
    },
  });
}

/** Brings a page up to date: settles its pending payment, and expires it when its time is up. */
export async function refreshSession(session) {
  if (!session || session.status !== "open") return session;

  const latest = await prisma.transaction.findFirst({ where: { checkoutSessionId: session.id }, orderBy: { createdAt: "desc" } });
  if (latest?.status === "pending") await settleTransaction(latest);

  const fresh = await prisma.checkoutSession.findUnique({ where: { id: session.id } });
  if (fresh.status === "open" && fresh.expiresAt < new Date()) {
    const stillPending = await prisma.transaction.count({ where: { checkoutSessionId: session.id, status: "pending" } });
    if (!stillPending) return prisma.checkoutSession.update({ where: { id: session.id }, data: { status: "expired" } });
  }
  return fresh;
}

/** The customer chose a method and entered their phone on the page. */
export async function payCheckoutSession({ session, method, phone }) {
  if (session.status === "paid") throw new PaymentError(409, "already_paid", "This payment is already complete.");
  if (session.status === "expired") throw new PaymentError(410, "checkout_expired", "This payment page has expired. Ask the business for a new link.");

  const pending = await prisma.transaction.findFirst({ where: { checkoutSessionId: session.id, status: "pending" } });
  if (pending) throw new PaymentError(409, "payment_in_progress", "A payment is already waiting for approval on the phone.");

  const tries = await prisma.transaction.count({ where: { checkoutSessionId: session.id } });
  if (tries >= MAX_TRIES_PER_CHECKOUT) throw new PaymentError(429, "too_many_attempts", "Too many tries on this page. Ask the business for a new link.");

  if (session.methods.length && !session.methods.includes(method)) throw new PaymentError(400, "method_unavailable", "This payment method isn't offered on this page.");

  const merchant = await prisma.merchant.findUnique({ where: { id: session.merchantId } });
  return startPayment({
    merchant,
    mode: session.mode,
    method,
    amount: Number(session.amount),
    currency: session.currency,
    phone,
    source: "checkout",
    apiKeyId: session.apiKeyId,
    checkoutSessionId: session.id,
    reference: session.reference,
    description: session.description,
    metadata: session.metadata ?? {},
  });
}
