import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { toPayoutAccount } from "../services/kyb.service.js";
import { makeDefault, removePayoutAccount, toPayout } from "../services/payout.service.js";
import { sendPayoutResult } from "../services/notify.service.js";
import { audit } from "../utils/audit.js";

// ─────────── The business's payout accounts: /panel/payout-accounts ───────────

const managersOnly = (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") {
    res.status(403);
    throw new Error("Only the owner or an admin can manage payout accounts");
  }
};

const findOwnAccount = async (req, res) => {
  const account = await prisma.payoutAccount.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });

  if (!account) {
    res.status(404);
    throw new Error("Payout account not found");
  }

  return account;
};

// GET /panel/payout-accounts
export const getPayoutAccounts = asyncHandler(async (req, res) => {
  const accounts = await prisma.payoutAccount.findMany({ where: { merchantId: req.merchant.id }, orderBy: { createdAt: "asc" } });

  res.status(200).json({ data: accounts.map(toPayoutAccount) });
});

const addPayoutAccount = async (req, merchantId, body) => {
  const { type, currency, accountName, accountNumber, bankName, walletProvider, isDefault } = body;
  const existing = await prisma.payoutAccount.count({ where: { merchantId, currency } });

  const account = await prisma.payoutAccount.create({
    data: {
      merchantId,
      type,
      currency,
      accountName,
      accountNumber,
      accountLast4: accountNumber.slice(-4),
      bankName: type === "bank" ? bankName : null,
      walletProvider: type === "mobile_wallet" ? walletProvider : null,
    },
  });

  if (existing === 0 || isDefault) await makeDefault(account);
  await audit(req, { action: "payout_account.added", merchantId, target: account.id, details: { type, currency, last4: account.accountLast4 } });

  return prisma.payoutAccount.findUnique({ where: { id: account.id } });
};

// POST /panel/payout-accounts — the first account in a currency becomes its default.
export const createPayoutAccount = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  const saved = await addPayoutAccount(req, req.merchant.id, req.body);
  res.status(201).json(toPayoutAccount(saved));
});

// POST /admin/merchants/:id/payout-accounts — staff add where the business gets paid.
export const createMerchantPayoutAccount = asyncHandler(async (req, res) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: req.params.id } });
  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }
  const saved = await addPayoutAccount(req, merchant.id, req.body);
  res.status(201).json(toPayoutAccount(saved));
});

// POST /panel/payout-accounts/:id/default
export const setDefaultPayoutAccount = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  const account = await findOwnAccount(req, res);

  await makeDefault(account);

  res.status(200).json({ message: "Default payout account changed" });
});

// DELETE /panel/payout-accounts/:id
export const deletePayoutAccount = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  const account = await findOwnAccount(req, res);

  await removePayoutAccount(account);
  await audit(req, { action: "payout_account.deleted", merchantId: req.merchant.id, target: account.id, details: { last4: account.accountLast4 } });

  res.status(200).json({ message: "Payout account deleted" });
});

// ─────────── Finance verifies accounts: /admin/payout-accounts ───────────

// POST /admin/payout-accounts/:id/verify { verified: true | false }
export const verifyPayoutAccount = asyncHandler(async (req, res) => {
  const account = await prisma.payoutAccount.findUnique({ where: { id: req.params.id } });

  if (!account) {
    res.status(404);
    throw new Error("Payout account not found");
  }

  const verified = req.body.verified === true;

  await prisma.payoutAccount.update({
    where: { id: account.id },
    data: verified ? { verifiedAt: new Date(), verifiedBy: req.user.id } : { verifiedAt: null, verifiedBy: null },
  });

  await audit(req, {
    action: verified ? "payout_account.verified" : "payout_account.unverified",
    merchantId: account.merchantId,
    target: account.id,
    details: { last4: account.accountLast4 },
  });

  res.status(200).json({ message: verified ? "Marked verified" : "Verification removed" });
});

// ─────────── Payouts across every business: /admin/payouts (finance) ───────────

// GET /admin/payouts?status=requested — oldest first while waiting, newest first otherwise. Full account details, to send the money.
export const getAllPayouts = asyncHandler(async (req, res) => {
  const status = ["requested", "paid", "rejected"].includes(req.query.status) ? req.query.status : undefined;
  const [payouts, counts] = await Promise.all([
    prisma.payout.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: status === "requested" ? "asc" : "desc" },
      take: 200,
      include: { merchant: { select: { id: true, legalName: true, tradingName: true } }, payoutAccount: true, reviewer: { select: { fullName: true } } },
    }),
    prisma.payout.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  res.status(200).json({
    data: payouts.map((p) => ({
      ...toPayout(p),
      merchant: { id: p.merchant.id, name: p.merchant.tradingName || p.merchant.legalName },
      account_number: p.payoutAccount?.accountNumber ?? null,
      account_verified: Boolean(p.payoutAccount?.verifiedAt),
      reviewed_by: p.reviewer?.fullName ?? null,
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  });
});

// Moves a waiting payout to paid or rejected. Only one staff member can win if two click at once.
const review = (status) =>
  asyncHandler(async (req, res) => {
    const data = status === "paid" ? { reference: req.body.reference } : { note: req.body.reason };
    const { count } = await prisma.payout.updateMany({
      where: { id: req.params.id, status: "requested" },
      data: { status, ...data, reviewedBy: req.user.id, reviewedAt: new Date() },
    });
    if (!count) {
      res.status(await prisma.payout.count({ where: { id: req.params.id } }) ? 409 : 404);
      throw new Error(res.statusCode === 409 ? "This payout was already handled" : "Payout not found");
    }

    const payout = await prisma.payout.findUnique({ where: { id: req.params.id } });
    await audit(req, { action: `payout.${status}`, merchantId: payout.merchantId, target: payout.id, details: { amount: Number(payout.amount), currency: payout.currency, ...data } });
    await sendPayoutResult(payout);
    res.status(200).json(toPayout(payout));
  });

// POST /admin/payouts/:id/paid { reference }
export const markPayoutPaid = review("paid");
// POST /admin/payouts/:id/reject { reason } — the money goes back to the balance
export const rejectPayout = review("rejected");
