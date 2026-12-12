import prisma from "../db/prisma.js";
import { panelUrl, sendEmail } from "../utils/email.js";
import { toMajor } from "../utils/money.js";
import { createAuthToken } from "../utils/tokens.js";

// Emails about things that happened: receipts, payouts, account changes, and alerts for staff.
// sendEmail never throws, so none of these can undo the action that triggered them.

const money = (amount, currency) => `${toMajor(amount, currency)} ${currency}`;
const businessName = (m) => m.tradingName || m.legalName;
const dateOf = (d) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";

const toOwner = async (merchant, template, data) => {
  const owner = await prisma.merchantUser.findFirst({ where: { merchantId: merchant.id, role: "owner", status: "active" } });
  if (owner) await sendEmail({ to: owner.email, template, merchantId: merchant.id, data: { fullName: owner.fullName, businessName: businessName(merchant), ...data } });
};

// The customer's email, if they gave one on the checkout page or the business saved one.
const customerEmail = (t) => t.checkoutSession?.billing?.email || t.customer?.email || null;

// A paid payment: a receipt to the customer.
export const sendReceipt = async (t) => {
  const to = customerEmail(t);
  if (!to) return;
  const provider = await prisma.provider.findUnique({ where: { code: t.method } });
  await sendEmail({
    to,
    template: "receipt",
    merchantId: t.merchantId,
    data: { businessName: businessName(t.merchant), amount: money(t.amount, t.currency), method: provider?.name ?? t.method, reference: t.reference, paymentId: t.id, date: dateOf(t.succeededAt ?? t.createdAt) },
  });
};

export const sendRefundReceipt = async (t, refund) => {
  const to = customerEmail(t);
  if (to) await sendEmail({ to, template: "refund_receipt", merchantId: t.merchantId, data: { businessName: businessName(t.merchant), amount: money(refund.amount, refund.currency), paymentId: t.id } });
};

// Finance marked a payout paid or rejected.
export const sendPayoutResult = async (payout) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: payout.merchantId } });
  const data = { amount: money(payout.amount, payout.currency), account: payout.accountLabel, reference: payout.reference, reason: payout.note, url: panelUrl("/balance") };
  await toOwner(merchant, payout.status === "paid" ? "payout_paid" : "payout_rejected", data);
};

// Staff suspended or reactivated a business.
export const sendStatusChange = (merchant, suspended, reason) =>
  toOwner(merchant, suspended ? "merchant_suspended" : "merchant_reactivated", { reason, url: panelUrl("/overview") });

// An email to every active staff member with one of these roles (super admins always).
export const alertStaff = async (roles, { heading, body, path, merchantId = null }) => {
  const staff = await prisma.user.findMany({ where: { status: "active", role: { in: ["super_admin", ...roles] } } });
  await Promise.all(staff.map((s) => sendEmail({ to: s.email, template: "staff_alert", merchantId, data: { fullName: s.fullName, heading, body, url: panelUrl(path) } })));
};

// A link to confirm a business person's email address.
export const sendVerifyEmail = async (member) => {
  const token = await createAuthToken({ userType: "merchant_user", userId: member.id, purpose: "verify_email" });
  return sendEmail({ to: member.email, template: "verify_email", merchantId: member.merchantId, data: { fullName: member.fullName, url: panelUrl(`/verify-email?token=${token}`) } });
};

export const sendPasswordChanged = (member) =>
  sendEmail({ to: member.email, template: "password_changed", merchantId: member.merchantId, data: { fullName: member.fullName, url: panelUrl("/forgot-password") } });
