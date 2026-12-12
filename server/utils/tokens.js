import prisma from "../db/prisma.js";
import { randomSecret, sha256 } from "./crypto.js";

// One-time links (password reset, invite). The link carries a random token; only its
// hash is stored, so someone reading the database can't use the links.

export const TOKEN_LIFETIME = {
  password_reset: 60 * 60 * 1000, // 60 minutes
  invite: 7 * 24 * 60 * 60 * 1000, // 7 days
  verify_email: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// Creates a link token and returns the raw value to put in the email.
// Any older unused token for the same person and purpose stops working.
export const createAuthToken = async ({ userType, userId, purpose }) => {
  await prisma.authToken.updateMany({
    where: { userType, userId, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = randomSecret();
  await prisma.authToken.create({
    data: {
      tokenHash: sha256(token),
      userType,
      userId,
      purpose,
      expiresAt: new Date(Date.now() + TOKEN_LIFETIME[purpose]),
    },
  });
  return token;
};

// Finds a token that is unused, not expired, for this kind of user and one of these purposes; null otherwise.
// The default (reset and invite) is what may set a password: an email-confirmation link never can.
export const findValidToken = async (token, userType, purposes = ["password_reset", "invite"]) => {
  if (typeof token !== "string" || token.length < 20) return null;

  const row = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.userType !== userType || !purposes.includes(row.purpose) || row.usedAt || row.expiresAt < new Date()) return null;
  return row;
};

export const markTokenUsed = (id) => prisma.authToken.update({ where: { id }, data: { usedAt: new Date() } });
