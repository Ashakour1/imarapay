import asyncHandler from "express-async-handler";
import prisma from "../../db/prisma.js";
import { methodsFor, refreshCheckout } from "../../services/checkout/checkout.service.js";
import { startPayment } from "../../services/payments.service.js";

// The hosted payment page (/c/:id in the panel) calls these. No sign-in: the random id is what opens it,
// so only send what the customer needs to see (no fees, no metadata, no keys).

const fail = (res, status, code, message) => {
  res.status(status);
  throw Object.assign(new Error(message), { publicCode: code });
};

const findCheckout = async (req, res) => {
  const found = await prisma.checkoutSession.findUnique({ where: { id: req.params.id }, include: { merchant: true } });
  if (!found) fail(res, 404, "not_found", "This payment page doesn't exist. Check the link with the business.");
  return found;
};

const cardBrand = (number) => {
  if (/^4/.test(number)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(number)) return "Mastercard";
  if (/^3[47]/.test(number)) return "Amex";
  return "Card";
};

// One payment at a time per page, so a double tap can't send two prompts.
const paying = new Set();

// GET /checkout/:id
export const getCheckoutPage = asyncHandler(async (req, res) => {
  const found = await findCheckout(req, res);
  const { session, payment } = await refreshCheckout(found);

  res.status(200).json({
    id: session.id,
    mode: session.mode,
    status: session.status,
    amount: Number(session.amount),
    currency: session.currency,
    description: session.description,
    product: session.product,
    terms: session.terms,
    termsUrl: session.termsUrl,
    business: found.merchant.tradingName || found.merchant.legalName,
    methods: session.status === "open" ? await methodsFor(session) : [],
    payment: payment
      ? { id: payment.id, status: payment.status, method: payment.method, phone: payment.customerPhone, card: payment.cardLast4 ? { brand: payment.cardBrand, last4: payment.cardLast4 } : null, failure: payment.failureMessage, failureCode: payment.failureCode, expiresAt: payment.expiresAt, succeededAt: payment.succeededAt }
      : null,
    billing: session.billing,
    successUrl: session.successUrl,
    cancelUrl: session.cancelUrl,
    expiresAt: session.expiresAt,
  });
});

// POST /checkout/:id/pay { method, name, email?, phone, address?, city?, country? } — sends the payment prompt to the customer's phone.
export const payCheckout = asyncHandler(async (req, res) => {
  const found = await findCheckout(req, res);
  if (paying.has(found.id)) fail(res, 409, "payment_pending", "A payment is already on its way to your phone.");
  paying.add(found.id);

  try {
    const { session, payment } = await refreshCheckout(found);
    if (session.status === "paid") fail(res, 409, "already_paid", "This has already been paid.");
    if (session.status !== "open") fail(res, 410, "checkout_expired", "This payment page has expired. Ask the business for a new link.");
    if (payment?.status === "pending") fail(res, 409, "payment_pending", "A payment is already waiting on your phone. Approve it, or wait for it to time out.");
    if (session.methods.length && !session.methods.includes(req.body.method)) fail(res, 400, "method_unavailable", "This payment method isn't offered here.");
    if ((session.terms || session.termsUrl) && req.body.acceptTerms !== true) fail(res, 400, "terms_required", `Agree to ${found.merchant.tradingName || found.merchant.legalName}'s terms to continue.`);

    // Cards: test mode only for now (the sandbox). Keep only the brand and last 4 digits, never the number or CVC.
    const provider = await prisma.provider.findUnique({ where: { code: req.body.method }, select: { type: true } });
    let card = null;
    if (provider?.type === "card") {
      if (session.mode === "live") fail(res, 400, "method_unavailable", "Card payments aren't available yet. Pay with mobile money.");
      if (!req.body.card) fail(res, 400, "card_required", "Enter your card details.");
      card = { brand: cardBrand(req.body.card.number), last4: req.body.card.number.slice(-4) };
    }

    // Keep the billing details on the page (the latest try wins), with when they agreed to the terms;
    // name and email also go on the customer's profile.
    const { name, email, address, city, country } = req.body;
    const termsAcceptedAt = session.terms || session.termsUrl ? new Date().toISOString() : undefined;
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { billing: { name, email, address, city, country, termsAcceptedAt } } });

    const txn = await startPayment({
      merchant: found.merchant,
      mode: session.mode,
      method: req.body.method,
      phone: req.body.phone,
      ip: req.ip,
      amount: Number(session.amount),
      currency: session.currency,
      source: "checkout",
      integration: session.source === "dashboard" ? "payment_links" : "hosted_checkout", // a link made in the dashboard, or a page made through the API
      apiKeyId: session.apiKeyId,
      reference: session.reference,
      description: session.description,
      metadata: session.metadata ?? {},
      customer: { name, email: email ?? undefined },
      card,
      checkoutSessionId: session.id,
    });

    res.status(201).json({ status: txn.status, failure: txn.failureMessage });
  } finally {
    paying.delete(found.id);
  }
});
