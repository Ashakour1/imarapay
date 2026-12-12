import bcrypt from "bcryptjs";
import prisma from "../db/prisma.js";
import { getSettings } from "./settings.service.js";

// Safe fields for a business's people. Never send passwordHash or twoFactorSecret.
export const memberFields = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
};

// The stored owner details. This is not the sign-in account.
export const toOwner = (o) =>
  o
    ? {
        id: o.id,
        fullName: o.fullName,
        email: o.email,
        phone: o.phone ?? null,
        idType: o.idType ?? null,
        idNumber: o.idNumber ?? null,
        idFileName: o.idFileName ?? null,
        createdAt: o.createdAt,
      }
    : null;

// What the panel shows for a merchant user. `invitePending` = invited, no password yet.
export const toMember = (m) => ({
  id: m.id,
  fullName: m.fullName,
  email: m.email,
  phone: m.phone ?? null,
  role: m.role,
  status: m.status,
  lastLoginAt: m.lastLoginAt,
  createdAt: m.createdAt,
  invitePending: m.passwordHash === null,
});

export const emailTaken = async (email) => Boolean(await prisma.merchantUser.findUnique({ where: { email } }));

// Creates a business and its owner together (if one fails, neither is saved).
// owner.password missing = the owner is invited and sets a password later.
// Returns null if the owner's email already has an account.
export const createMerchantWithOwner = async ({ owner, ...business }) => {
  if (await emailTaken(owner.email)) return null;

  return prisma.merchant.create({
    data: {
      integrations: (await getSettings()).payments.defaultIntegrations, // Admin › Settings › Payments
      ...business,
      owner: {
        create: {
          fullName: owner.fullName,
          email: owner.email,
          phone: owner.phone ?? null,
          idType: owner.idType ?? null,
          idNumber: owner.idNumber ?? null,
        },
      },
      users: {
        create: {
          fullName: owner.fullName,
          email: owner.email,
          phone: owner.phone ?? null,
          role: "owner",
          passwordHash: owner.password ? await bcrypt.hash(owner.password, 12) : null,
        },
      },
    },
    include: { users: true, owner: true, tier: true },
  });
};
