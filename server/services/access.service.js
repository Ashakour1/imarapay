import prisma from "../db/prisma.js";
import { panelUrl, sendEmail } from "../utils/email.js";
import { createAuthToken } from "../utils/tokens.js";

// Emails that give someone a way in: invites and password resets.

const businessName = (merchant) => merchant.tradingName || merchant.legalName;

// Sends an invite link to a merchant user who has no password yet.
export const sendInvite = async (member) => {
  const merchant = member.merchant ?? (await prisma.merchant.findUnique({ where: { id: member.merchantId } }));
  const token = await createAuthToken({ userType: "merchant_user", userId: member.id, purpose: "invite" });

  return sendEmail({
    to: member.email,
    template: "invite",
    merchantId: merchant.id,
    data: { fullName: member.fullName, businessName: businessName(merchant), url: panelUrl(`/accept-invite?token=${token}`) },
  });
};

// Sends a password-reset link. kind: "user" (staff) or "merchant_user".
export const sendPasswordReset = async (person, kind) => {
  const token = await createAuthToken({ userType: kind, userId: person.id, purpose: "password_reset" });
  const path = kind === "user" ? "/admin/reset-password" : "/reset-password";

  return sendEmail({
    to: person.email,
    template: "password_reset",
    merchantId: person.merchantId ?? null,
    data: { fullName: person.fullName, url: panelUrl(`${path}?token=${token}`) },
  });
};

// Tells the owner the verification result.
export const sendKybResult = async (merchant, approved, note) => {
  const owner = await prisma.merchantUser.findFirst({ where: { merchantId: merchant.id, role: "owner" } });
  if (!owner) return null;

  return sendEmail({
    to: owner.email,
    template: approved ? "kyb_approved" : "kyb_rejected",
    merchantId: merchant.id,
    data: {
      fullName: owner.fullName,
      businessName: businessName(merchant),
      note,
      url: panelUrl(approved ? "/overview" : "/verification"),
    },
  });
};
