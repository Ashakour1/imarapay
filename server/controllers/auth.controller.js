import bcrypt from "bcryptjs";
import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { endSession, startSession } from "../utils/session.js";
import { merchantLoginLimiter, staffLoginLimiter } from "../middlewares/rateLimit.js";
import { createMerchantWithOwner } from "../services/merchant.service.js";
import { getSettings } from "../services/settings.service.js";
import { sendVerifyEmail } from "../services/notify.service.js";
import { blockedBy } from "../services/blocklist.service.js";
import { audit } from "../utils/audit.js";

// Compared against when the email doesn't exist, so a wrong email takes as long
// as a wrong password and nobody can tell which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

const WRONG_LOGIN = "Email or password is incorrect";

// What the panel receives from /admin/me.
const staffMe = (user) => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role });

// What the panel receives from /panel/me.
const merchantMe = async (member, merchant) => ({
  user: { id: member.id, fullName: member.fullName, email: member.email, role: member.role, emailVerified: Boolean(member.emailVerifiedAt) },
  merchant: {
    id: merchant.id,
    legalName: merchant.legalName,
    tradingName: merchant.tradingName,
    country: merchant.country,
    businessType: merchant.businessType,
    registrationNo: merchant.registrationNo,
    website: merchant.website,
    tierName: merchant.tier?.name ?? merchant.tierCode,
    status: merchant.status,
    kybStatus: merchant.kybStatus,
    kybNote: merchant.kybNote,
    integrations: merchant.integrations,
    createdAt: merchant.createdAt,
  },
  notices: await (async () => {
    const { announcement, tone, maintenance, maintenanceMessage } = (await getSettings()).notices; // Admin › Settings › Notices
    return { announcement: announcement || null, tone, maintenance, maintenanceMessage: maintenanceMessage || null };
  })(),
  counts: {
    users: await prisma.merchantUser.count({ where: { merchantId: merchant.id, status: { not: "deleted" } } }),
    documents: await prisma.kybDocument.count({ where: { merchantId: merchant.id } }),
    activeKeys: await prisma.apiKey.count({ where: { merchantId: merchant.id, revokedAt: null } }),
    payoutAccounts: await prisma.payoutAccount.count({ where: { merchantId: merchant.id } }),
  },
});

// ───────────────────────── Staff (/admin) ─────────────────────────

// POST /admin/auth/login
export const staffLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  // A deleted account answers exactly like an email that doesn't exist.
  if (!user || !passwordOk || user.status === "deleted") {
    staffLoginLimiter.fail(req);
    res.status(401);
    throw new Error(WRONG_LOGIN);
  }

  if (user.status !== "active") {
    res.status(403);
    throw new Error("This account is turned off. Ask a super admin to turn it back on.");
  }

  staffLoginLimiter.reset(req);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  startSession(res, "staff", user);
  await audit(req, { action: "staff.signed_in", actor: { type: "user", ...user } });

  res.status(200).json(staffMe(user));
});

// POST /admin/auth/logout
export const staffLogout = asyncHandler(async (req, res) => {
  endSession(res, "staff");
  res.status(200).json({ message: "Signed out" });
});

// GET /admin/me
export const getStaffMe = asyncHandler(async (req, res) => {
  res.status(200).json(staffMe(req.user));
});

// ───────────────────────── Merchants (/panel) ─────────────────────────

// POST /panel/auth/register — create a business and its owner, then sign the owner in.
export const merchantRegister = asyncHandler(async (req, res) => {
  const { signups, company } = await getSettings();
  if (!signups.open) {
    res.status(403);
    throw Object.assign(new Error(`New sign-ups are paused right now. Write to ${company.supportEmail} and we'll set up your account.`), { publicCode: "signups_closed" });
  }

  if (await blockedBy({ email: req.body.owner.email, ip: req.ip })) {
    res.status(403);
    throw Object.assign(new Error(`We can't open an account for you. Write to ${company.supportEmail} if you think this is a mistake.`), { publicCode: "blocked" });
  }

  const merchant = await createMerchantWithOwner(req.body);

  if (!merchant) {
    res.status(400);
    throw new Error("This email already has an account. Sign in instead.");
  }

  const owner = merchant.users[0];
  startSession(res, "merchant", owner);
  await audit(req, { action: "merchant.registered", merchantId: merchant.id, actor: { type: "merchant_user", ...owner } });
  await sendVerifyEmail(owner);

  res.status(201).json(await merchantMe(owner, merchant));
});

// POST /panel/auth/login
export const merchantLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const member = await prisma.merchantUser.findUnique({ where: { email }, include: { merchant: { include: { tier: true } } } });
  // passwordHash is null for someone who was invited and hasn't set a password yet.
  const passwordOk = await bcrypt.compare(password, member?.passwordHash ?? DUMMY_HASH);

  if (!member || !member.passwordHash || !passwordOk || member.status === "deleted") {
    merchantLoginLimiter.fail(req);
    res.status(401);
    throw new Error(WRONG_LOGIN);
  }

  if (member.status === "suspended") {
    res.status(403);
    throw new Error("Your access was turned off. Ask the business owner to turn it back on.");
  }

  if (member.merchant.status === "closed") {
    res.status(403);
    throw new Error("This business account is closed. Contact ImaraPay support.");
  }

  merchantLoginLimiter.reset(req);
  await prisma.merchantUser.update({ where: { id: member.id }, data: { lastLoginAt: new Date() } });
  startSession(res, "merchant", member);

  const { merchant, ...person } = member;
  res.status(200).json(await merchantMe(person, merchant));
});

// POST /panel/auth/logout
export const merchantLogout = asyncHandler(async (req, res) => {
  endSession(res, "merchant");
  res.status(200).json({ message: "Signed out" });
});

// GET /panel/me
export const getMerchantMe = asyncHandler(async (req, res) => {
  res.status(200).json(await merchantMe(req.member, req.merchant));
});
