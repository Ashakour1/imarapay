import prisma from "../../db/prisma.js";
import { getSettings } from "../settings.service.js";
import { newId } from "../../utils/ids.js";
import { settleTransaction } from "../payments.service.js";

// Hosted checkout: a page ImaraPay hosts where the customer picks a wallet and pays.
// The business creates it (API now, payment links later) and sends the customer to its url.

const PAGE_ORIGIN = process.env.PANEL_ORIGIN || "http://localhost:3000";

const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, publicCode: code });
};

export const checkoutUrl = (id) => `${PAGE_ORIGIN}/c/${id}`;

// The wallets this page can offer: active, in its currency, switched on for its mode
// (live also needs our keys for that gateway), and only the ones the business picked, if it picked any.
export const methodsFor = async ({ mode, currency, methods = [] }) => {
  const providers = await prisma.provider.findMany({
    where: {
      status: "active",
      currencies: { has: currency },
      ...(mode === "live" ? { liveEnabled: true, accounts: { some: { mode: "live", credentialsEnc: { not: null } } } } : { testEnabled: true }),
      ...(methods.length ? { code: { in: methods } } : {}),
    },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });
  return providers.map((p) => ({ code: p.code, name: p.name, logo: p.logo, type: p.type }));
};

export const createCheckout = async ({ merchant, mode, source, apiKeyId = null, createdBy = null, amount, currency, description = null, product = null, terms = null, termsUrl = null, reference = null, methods = [], successUrl = null, cancelUrl = null, metadata = {} }) => {

  // 1. Check
  if (merchant.status === "closed") fail(403, "account_closed", "This business account is closed.");
  if (mode === "live" && merchant.status !== "active") fail(403, "account_inactive", "This business isn't active for live payments yet.");

  const available = await methodsFor({ mode, currency, methods });
  const missing = methods.filter((code) => !available.some((m) => m.code === code));
  if (missing.length) fail(400, "method_unavailable", `Not available for ${currency} right now: ${missing.join(", ")}.`);
  if (!available.length) fail(400, "method_unavailable", `No payment method is available for ${currency} right now.`);

  // 2. Save it
  return prisma.checkoutSession.create({
    data: {
      id: newId("cs"),
      merchantId: merchant.id,
      mode,
      source,
      apiKeyId,
      createdBy,
      amount,
      currency,
      description,
      product: product ?? undefined, // Prisma refuses a plain null for a Json column
      terms,
      termsUrl,
      reference,
      methods,
      successUrl,
      cancelUrl,
      metadata,
      expiresAt: new Date(Date.now() + (await getSettings()).payments.checkoutHours * 3_600_000), // Admin › Settings › Payments
    },
  });
};

// The checkout as it is now, with its latest payment. Finishes that payment if the sandbox has answered,
// and closes the page once its time is up (unless a payment is still waiting on a phone).
export const refreshCheckout = async (session) => {
  const last = await prisma.transaction.findFirst({ where: { checkoutSessionId: session.id }, orderBy: { createdAt: "desc" } });
  const payment = await settleTransaction(last);

  if (session.status === "open" && session.expiresAt <= new Date() && payment?.status !== "pending") {
    await prisma.checkoutSession.updateMany({ where: { id: session.id, status: "open" }, data: { status: "expired" } });
  }

  return { session: await prisma.checkoutSession.findUnique({ where: { id: session.id } }), payment };
};

export const toCheckout = (s) => ({
  id: s.id,
  object: "checkout_session",
  mode: s.mode,
  url: checkoutUrl(s.id),
  status: s.status,
  amount: Number(s.amount),
  currency: s.currency,
  description: s.description,
  product: s.product,
  terms: s.terms,
  termsUrl: s.termsUrl,
  reference: s.reference,
  methods: s.methods,
  successUrl: s.successUrl,
  cancelUrl: s.cancelUrl,
  metadata: s.metadata ?? {},
  billing: s.billing,
  expiresAt: s.expiresAt,
  paidAt: s.paidAt,
  createdAt: s.createdAt,
});
