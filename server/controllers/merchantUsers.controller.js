import bcrypt from "bcryptjs";
import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { sendInvite, sendPasswordReset } from "../services/access.service.js";
import { emailTaken, toMember } from "../services/merchant.service.js";
import { audit } from "../utils/audit.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// ─────────── A business's users, managed by staff: /admin/merchants/:merchantId/users ───────────

// Finds a person in this business (not deleted), or stops with 404.
const findMember = async (req, res) => {
  const member = await prisma.merchantUser.findFirst({
    where: { id: req.params.id, merchantId: req.params.merchantId, status: { not: "deleted" } },
  });

  if (!member) {
    res.status(404);
    throw new Error("User not found");
  }

  return member;
};

// POST /admin/merchants/:merchantId/users
export const createMerchantUser = asyncHandler(async (req, res) => {
  const { merchantId } = req.params;
  const { fullName, email, role, temporaryPassword } = req.body;

  const merchant = await prisma.merchant.findUnique({ where: { id: merchantId } });

  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }

  if (await emailTaken(email)) {
    res.status(400);
    throw new Error("This email already has an account");
  }

  const member = await prisma.merchantUser.create({
    data: {
      merchantId,
      fullName,
      email,
      role,
      // No password = invited: they get an email with a link to set one.
      passwordHash: temporaryPassword ? await bcrypt.hash(temporaryPassword, 12) : null,
    },
  });

  if (!temporaryPassword) await sendInvite({ ...member, merchant });
  await audit(req, { action: "merchant_user.added", merchantId, target: member.id, details: { email, role } });

  res.status(201).json(toMember(member));
});

// PATCH /admin/merchants/:merchantId/users/:id — change name or role.
// Giving someone the "owner" role moves ownership: the current owner becomes an admin.
export const updateMerchantUser = asyncHandler(async (req, res) => {
  const member = await findMember(req, res);
  const { fullName, role } = req.body;

  if (member.role === "owner" && role && role !== "owner") {
    res.status(400);
    throw new Error("To change the owner, make someone else the owner");
  }

  if (role === "owner" && member.role !== "owner") {
    if (member.status !== "active" || member.passwordHash === null) {
      res.status(400);
      throw new Error("Only an active user who has signed in can become the owner");
    }

    // In order: the old owner steps down first, because a business can have only one owner.
    await prisma.$transaction([
      prisma.merchantUser.updateMany({
        where: { merchantId: member.merchantId, role: "owner" },
        data: { role: "admin" },
      }),
      prisma.merchantUser.update({
        where: { id: member.id },
        data: { role: "owner", ...(fullName ? { fullName } : {}) },
      }),
    ]);
  } else {
    await prisma.merchantUser.update({
      where: { id: member.id },
      data: { ...(fullName ? { fullName } : {}), ...(role ? { role } : {}) },
    });
  }

  const updated = await prisma.merchantUser.findUnique({ where: { id: member.id } });
  await audit(req, { action: "merchant_user.updated", merchantId: member.merchantId, target: member.id, details: { email: member.email, ...req.body } });
  res.status(200).json(toMember(updated));
});

// DELETE /admin/merchants/:merchantId/users/:id — removed from the business; the row is kept.
export const deleteMerchantUser = asyncHandler(async (req, res) => {
  const member = await findMember(req, res);

  if (member.role === "owner") {
    res.status(400);
    throw new Error("The owner can't be removed. Make someone else the owner first.");
  }

  await prisma.merchantUser.update({
    where: { id: member.id },
    data: { status: "deleted", sessionVersion: { increment: 1 } },
  });

  await audit(req, { action: "merchant_user.deleted", merchantId: member.merchantId, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "User removed" });
});

// ─────────── Everyone who can sign in to any business: /admin/users ───────────

// Panel tabs -> database filters. "invited" = active but no password yet.
const STATUS_FILTER = {
  active: { status: "active", passwordHash: { not: null } },
  invited: { status: "active", passwordHash: null },
  disabled: { status: "suspended" },
};

// GET /admin/users?status=invited&role=developer&q=hodan
export const getAllMerchantUsers = asyncHandler(async (req, res) => {
  const { status, role, q } = req.query;
  const notDeleted = { status: { not: "deleted" } };

  const where = {
    AND: [
      notDeleted,
      STATUS_FILTER[status] ?? {},
      role ? { role } : {},
      q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              { merchant: { legalName: { contains: q, mode: "insensitive" } } },
              { merchant: { tradingName: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };

  const [rows, total, active, invited, disabled, active7d] = await Promise.all([
    prisma.merchantUser.findMany({
      where,
      include: { merchant: { select: { legalName: true, tradingName: true, status: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.merchantUser.count({ where: notDeleted }),
    prisma.merchantUser.count({ where: STATUS_FILTER.active }),
    prisma.merchantUser.count({ where: STATUS_FILTER.invited }),
    prisma.merchantUser.count({ where: STATUS_FILTER.disabled }),
    prisma.merchantUser.count({ where: { ...notDeleted, lastLoginAt: { gte: new Date(Date.now() - WEEK_MS) } } }),
  ]);

  res.status(200).json({
    data: rows.map(({ merchant, ...m }) => ({
      ...toMember(m),
      merchantId: m.merchantId,
      merchantName: merchant.tradingName || merchant.legalName,
      merchantStatus: merchant.status,
    })),
    totals: { total, active, invited, disabled, active7d },
  });
});

// Finds any business person by :id (not deleted), or stops with 404.
const findAnyMember = async (req, res) => {
  const member = await prisma.merchantUser.findFirst({ where: { id: req.params.id, status: { not: "deleted" } } });

  if (!member) {
    res.status(404);
    throw new Error("User not found");
  }

  return member;
};

// POST /admin/users/:id/disable — blocked and signed out everywhere.
export const disableMerchantUser = asyncHandler(async (req, res) => {
  const member = await findAnyMember(req, res);

  if (member.role === "owner") {
    res.status(400);
    throw new Error("Owners can't be disabled. Move ownership first, or suspend the business.");
  }

  await prisma.merchantUser.update({
    where: { id: member.id },
    data: { status: "suspended", sessionVersion: { increment: 1 } },
  });

  await audit(req, { action: "merchant_user.disabled", merchantId: member.merchantId, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "User disabled" });
});

// POST /admin/users/:id/enable
export const enableMerchantUser = asyncHandler(async (req, res) => {
  const member = await findAnyMember(req, res);

  await prisma.merchantUser.update({ where: { id: member.id }, data: { status: "active" } });

  await audit(req, { action: "merchant_user.enabled", merchantId: member.merchantId, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "User enabled" });
});

// POST /admin/users/:id/sign-out — ends every session; they can sign in again.
export const signOutMerchantUser = asyncHandler(async (req, res) => {
  const member = await findAnyMember(req, res);

  await prisma.merchantUser.update({ where: { id: member.id }, data: { sessionVersion: { increment: 1 } } });

  await audit(req, { action: "merchant_user.signed_out", merchantId: member.merchantId, target: member.id, details: { email: member.email } });
  res.status(200).json({ message: "Signed out of every device" });
});

// POST /admin/users/:id/send-access — emails a new invite (no password yet) or a reset link.
export const sendAccessEmail = asyncHandler(async (req, res) => {
  const member = await findAnyMember(req, res);

  if (member.status !== "active") {
    res.status(400);
    throw new Error("Enable this user first");
  }

  const invite = member.passwordHash === null;
  if (invite) await sendInvite(member);
  else await sendPasswordReset(member, "merchant_user");

  await audit(req, {
    action: invite ? "merchant_user.invite_sent" : "merchant_user.reset_sent",
    merchantId: member.merchantId,
    target: member.id,
    details: { email: member.email },
  });
  res.status(200).json({ message: invite ? "Invitation sent" : "Reset link sent" });
});
