import bcrypt from "bcryptjs";
import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { sendInvite } from "../services/access.service.js";
import { emailTaken, toMember } from "../services/merchant.service.js";
import { sendPasswordChanged, sendVerifyEmail } from "../services/notify.service.js";
import { audit } from "../utils/audit.js";
import { startSession } from "../utils/session.js";
import { findValidToken, markTokenUsed } from "../utils/tokens.js";

// The business's own team (/panel/team), each person's profile (/panel/profile)
// and confirming an email address (/panel/auth/verify-email).

const fail = (res, status, message) => {
  res.status(status);
  throw new Error(message);
};

// ─────────── Team: the owner and admins manage everyone except the owner ───────────

const managersOnly = (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") fail(res, 403, "Only the owner or an admin can manage the team");
};

const findTeammate = async (req, res) => {
  managersOnly(req, res);
  const member = await prisma.merchantUser.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id, status: { not: "deleted" } } });
  if (!member) fail(res, 404, "Person not found");
  if (member.id === req.member.id) fail(res, 400, "Change your own details on your profile page");
  if (member.role === "owner") fail(res, 403, "The owner can't be changed here");
  return member;
};

// GET /panel/team — everyone can see who's on the team.
export const getTeam = asyncHandler(async (req, res) => {
  const people = await prisma.merchantUser.findMany({ where: { merchantId: req.merchant.id, status: { not: "deleted" } }, orderBy: { createdAt: "asc" } });
  res.status(200).json({ data: people.map(toMember) });
});

// POST /panel/team { fullName, email, role } — they get an email to set a password.
export const inviteTeammate = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  const { fullName, email, role } = req.body;
  if (await emailTaken(email)) fail(res, 400, "This email already has an ImaraPay account");
  if ((await prisma.merchantUser.count({ where: { merchantId: req.merchant.id, status: { not: "deleted" } } })) >= 50) fail(res, 400, "A team can have up to 50 people");

  const member = await prisma.merchantUser.create({ data: { merchantId: req.merchant.id, fullName, email, role } });
  await sendInvite({ ...member, merchant: req.merchant });
  await audit(req, { action: "merchant_user.added", merchantId: req.merchant.id, target: member.id, details: { email, role } });
  res.status(201).json(toMember(member));
});

// PATCH /panel/team/:id { role?, status? } — status "suspended" turns access off, "active" back on.
export const updateTeammate = asyncHandler(async (req, res) => {
  const member = await findTeammate(req, res);
  const { role, status } = req.body;
  const updated = await prisma.merchantUser.update({
    where: { id: member.id },
    data: { ...(role ? { role } : {}), ...(status ? { status } : {}), ...(status === "suspended" ? { sessionVersion: { increment: 1 } } : {}) },
  });
  await audit(req, { action: status === "suspended" ? "merchant_user.disabled" : status === "active" ? "merchant_user.enabled" : "merchant_user.updated", merchantId: req.merchant.id, target: member.id, details: { email: member.email, ...req.body } });
  res.status(200).json(toMember(updated));
});

// DELETE /panel/team/:id — removed and signed out; the row stays for the history.
export const removeTeammate = asyncHandler(async (req, res) => {
  const member = await findTeammate(req, res);
  await prisma.merchantUser.update({ where: { id: member.id }, data: { status: "deleted", sessionVersion: { increment: 1 } } });
  await audit(req, { action: "merchant_user.deleted", merchantId: req.merchant.id, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "Removed from the team" });
});

// POST /panel/team/:id/resend — a new invite link for someone who hasn't set a password yet.
export const resendInvite = asyncHandler(async (req, res) => {
  const member = await findTeammate(req, res);
  if (member.passwordHash) fail(res, 400, "They already joined. They can use “Forgot password” to sign in.");
  await sendInvite({ ...member, merchant: req.merchant });
  await audit(req, { action: "merchant_user.invite_sent", merchantId: req.merchant.id, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "Invitation sent again" });
});

// ─────────── Profile: the signed-in person ───────────

const profileOf = (m) => ({ ...toMember(m), emailVerified: Boolean(m.emailVerifiedAt) });

// GET /panel/profile
export const getProfile = asyncHandler(async (req, res) => {
  res.status(200).json(profileOf(req.member));
});

// PATCH /panel/profile { fullName?, phone? }
export const updateProfile = asyncHandler(async (req, res) => {
  const updated = await prisma.merchantUser.update({ where: { id: req.member.id }, data: req.body });
  await audit(req, { action: "profile.updated", merchantId: req.merchant.id, target: req.member.id, details: { fields: Object.keys(req.body) } });
  res.status(200).json(profileOf(updated));
});

const checkPassword = async (req, res) => {
  if (!(await bcrypt.compare(req.body.currentPassword, req.member.passwordHash ?? ""))) fail(res, 400, "Your current password is wrong");
};

// POST /panel/profile/password { currentPassword, newPassword } — other devices are signed out, this one stays in.
export const changePassword = asyncHandler(async (req, res) => {
  await checkPassword(req, res);
  const updated = await prisma.merchantUser.update({
    where: { id: req.member.id },
    data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12), sessionVersion: { increment: 1 } },
  });
  startSession(res, "merchant", updated);
  await sendPasswordChanged(updated);
  await audit(req, { action: "profile.password_changed", merchantId: req.merchant.id, target: req.member.id });
  res.status(200).json({ message: "Password changed. Other devices were signed out." });
});

// POST /panel/profile/email { currentPassword, email } — the new address must be confirmed.
export const changeEmail = asyncHandler(async (req, res) => {
  await checkPassword(req, res);
  const { email } = req.body;
  if (email === req.member.email) fail(res, 400, "That's already your email");
  if (await emailTaken(email)) fail(res, 400, "This email already has an ImaraPay account");

  const updated = await prisma.merchantUser.update({ where: { id: req.member.id }, data: { email, emailVerifiedAt: null } });
  await sendVerifyEmail(updated);
  await audit(req, { action: "profile.email_changed", merchantId: req.merchant.id, target: req.member.id, details: { from: req.member.email, to: email } });
  res.status(200).json(profileOf(updated));
});

// POST /panel/profile/verify-email — sends the confirmation link again.
export const resendVerification = asyncHandler(async (req, res) => {
  if (req.member.emailVerifiedAt) fail(res, 400, "Your email is already confirmed");
  await sendVerifyEmail(req.member);
  res.status(200).json({ message: `We sent a new link to ${req.member.email}` });
});

// POST /panel/auth/verify-email { token } — the link in the email. No sign-in needed.
export const verifyEmail = asyncHandler(async (req, res) => {
  const row = await findValidToken(req.body?.token, "merchant_user", ["verify_email"]);
  if (!row) fail(res, 400, "This link has expired or was already used. Sign in and ask for a new one.");
  await prisma.merchantUser.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
  await markTokenUsed(row.id);
  res.status(200).json({ message: "Email confirmed" });
});
