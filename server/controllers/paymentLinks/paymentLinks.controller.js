import asyncHandler from "express-async-handler";
import prisma from "../../db/prisma.js";
import { createCheckout, refreshCheckout, toCheckout } from "../../services/checkout/checkout.service.js";
import { audit } from "../../utils/audit.js";
import { INTEGRATIONS } from "../../validators/merchant.validator.js";

// Payment links: a hosted checkout page made from the dashboard, to send by WhatsApp, SMS or email.
// Each link takes one payment. /panel/payment-links

const notViewer = (req, res) => {
  if (req.member.role === "viewer") {
    res.status(403);
    throw new Error("Viewers can't create payment links");
  }
};

// GET /panel/payment-links?mode=test — newest first, and the currencies a link can use.
export const getPaymentLinks = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "live" ? "live" : "test";
  const [links, providers] = await Promise.all([
    prisma.checkoutSession.findMany({
      where: { merchantId: req.merchant.id, mode, source: "dashboard" },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { transactions: { where: { status: { in: ["succeeded", "refunded", "partially_refunded"] } }, select: { id: true }, take: 1 } },
    }),
    prisma.provider.findMany({ where: { status: "active", ...(mode === "live" ? { liveEnabled: true } : { testEnabled: true }) }, select: { currencies: true } }),
  ]);

  // A link whose time ran out shows as expired (unless a payment is still on its way).
  const fresh = await Promise.all(links.map(async (l) => (l.status === "open" && l.expiresAt <= new Date() ? { ...(await refreshCheckout(l)).session, transactions: l.transactions } : l)));

  res.status(200).json({
    data: fresh.map((l) => ({ ...toCheckout(l), paymentId: l.transactions?.[0]?.id ?? null })),
    currencies: [...new Set(providers.flatMap((p) => p.currencies))].sort(),
  });
});

// POST /panel/payment-links { mode, amount, currency, description, reference?, expiresInDays }
export const createPaymentLink = asyncHandler(async (req, res) => {
  notViewer(req, res);
  // ImaraPay turns payment links on per business (admin merchant page). Links already made keep working.
  if (!req.merchant.integrations.includes("payment_links")) {
    res.status(403);
    throw Object.assign(new Error(`${INTEGRATIONS.payment_links} isn't one of your integration options. Contact ImaraPay to add it.`), { publicCode: "integration_not_enabled" });
  }
  const { mode, expiresInDays, ...rest } = req.body;
  const session = await createCheckout({ ...rest, merchant: req.merchant, mode, source: "dashboard", createdBy: req.member.id });
  const link = await prisma.checkoutSession.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + expiresInDays * 86_400_000) } });

  await audit(req, { action: "payment_link.created", merchantId: req.merchant.id, target: link.id, details: { mode, amount: rest.amount, currency: rest.currency } });
  res.status(201).json({ ...toCheckout(link), paymentId: null });
});

// POST /panel/payment-links/:id/deactivate — the link stops working (unless it was already paid).
export const deactivatePaymentLink = asyncHandler(async (req, res) => {
  notViewer(req, res);
  const { count } = await prisma.checkoutSession.updateMany({
    where: { id: req.params.id, merchantId: req.merchant.id, source: "dashboard", status: "open" },
    data: { status: "expired", expiresAt: new Date() },
  });
  if (!count) {
    res.status(400);
    throw new Error("This link is already paid or closed");
  }
  await audit(req, { action: "payment_link.deactivated", merchantId: req.merchant.id, target: req.params.id });
  res.status(200).json({ message: "Link deactivated" });
});
