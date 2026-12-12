import asyncHandler from "express-async-handler";
import prisma from "../../db/prisma.js";
import { inDollars, listTransactions, settlePending, settleTransaction, startPayment, toTransaction } from "../../services/payments.service.js";
import { createCheckout, refreshCheckout, toCheckout } from "../../services/checkout/checkout.service.js";
import { toMajor } from "../../utils/money.js";
import { INTEGRATIONS } from "../../validators/merchant.validator.js";

// The API we give businesses (/v1). req.merchant, req.mode and req.apiKey come from their secret key.

const notFound = (res, what) => {
  res.status(404);
  throw Object.assign(new Error(`${what} not found`), { publicCode: "not_found" });
};


// A business can only use the integration options ImaraPay gave it.
const needs = (req, res, option) => {
  if (req.merchant.integrations.includes(option)) return;
  res.status(403);
  throw Object.assign(new Error(`${INTEGRATIONS[option]} isn't one of your integration options. Contact ImaraPay to add it.`), { publicCode: "integration_not_enabled" });
};

// POST /v1/payments — sends a payment prompt to the customer's phone and waits for their answer
// (up to 60 seconds). Returns succeeded or failed; pending only if the customer didn't answer in time.
export const createPayment = asyncHandler(async (req, res) => {
  needs(req, res, "api");
  const txn = await startPayment({ ...req.body, merchant: req.merchant, mode: req.mode, source: "api", integration: "api", apiKeyId: req.apiKey.id });
  res.status(201).json(inDollars(toTransaction(txn)));
});
// GET /v1/transactions/:id — how a payment went.
export const getTransaction = asyncHandler(async (req, res) => {
  const found = await prisma.transaction.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id, mode: req.mode } });
  if (!found) notFound(res, "Transaction");

  res.status(200).json(inDollars(toTransaction(await settleTransaction(found))));
});

// POST /v1/checkout/sessions — a hosted payment page. Send the customer to `url`.
export const createCheckoutSession = asyncHandler(async (req, res) => {
  needs(req, res, "hosted_checkout");
  const session = await createCheckout({ ...req.body, merchant: req.merchant, mode: req.mode, source: "api", apiKeyId: req.apiKey.id });
  res.status(201).json({ ...toCheckout(session), amount: Number(toMajor(session.amount, session.currency)), payment: null });
});

// GET /v1/checkout/sessions/:id — whether the customer paid, with the payment.
export const getCheckoutSession = asyncHandler(async (req, res) => {
  const found = await prisma.checkoutSession.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id, mode: req.mode } });
  if (!found) notFound(res, "Checkout session");

  const { session, payment } = await refreshCheckout(found);
  res.status(200).json({ ...toCheckout(session), amount: Number(toMajor(session.amount, session.currency)), payment: payment ? inDollars(toTransaction(payment)) : null });
});

// GET /v1/transactions?limit=25&starting_after=txn_…&status=succeeded
export const getTransactions = asyncHandler(async (req, res) => {
  const where = { merchantId: req.merchant.id, mode: req.mode, ...(req.query.status ? { status: String(req.query.status) } : {}) };
  await settlePending({ merchantId: req.merchant.id, mode: req.mode });
  const page = await listTransactions(where, req.query);
  res.status(200).json({ ...page, data: page.data.map(inDollars) });
});
