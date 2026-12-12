import bcrypt from "bcryptjs";
import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { sendPasswordReset } from "../services/access.service.js";
import { audit } from "../utils/audit.js";
import { findValidToken, markTokenUsed } from "../utils/tokens.js";

// Forgot password, reset password and accept invite — for staff (/admin/auth/*)
// and merchant users (/panel/auth/*). The same three handlers are made for each.
//
//   kind "user"          -> staff, users table, passwords of 12+ characters
//   kind "merchant_user" -> business people, merchant_users table, 10+ characters

const table = (kind) => (kind === "user" ? prisma.user : prisma.merchantUser);
export const MIN_PASSWORD = { user: 12, merchant_user: 10 };

export const passwordHandlers = (kind) => ({
  // POST /auth/forgot-password { email }
  // Always answers the same, so nobody can find out which emails have accounts.
  forgotPassword: asyncHandler(async (req, res) => {
    const person = await table(kind).findUnique({ where: { email: req.body.email } });

    if (person && person.status === "active") {
      await sendPasswordReset(person, kind);
    }

    res.status(200).json({ message: "If this email has an account, a reset link is on its way." });
  }),

  // GET /auth/token?token=… — is this link still good, and whose is it?
  checkToken: asyncHandler(async (req, res) => {
    const row = await findValidToken(req.query.token, kind);
    const person = row ? await table(kind).findUnique({ where: { id: row.userId } }) : null;

    if (!row || !person || person.status !== "active") {
      return res.status(200).json({ valid: false });
    }

    res.status(200).json({ valid: true, purpose: row.purpose, email: person.email, fullName: person.fullName });
  }),

  // POST /auth/reset-password { token, password } — sets the password from a reset or invite link.
  // Signs the person out everywhere else, and the link stops working.
  resetPassword: asyncHandler(async (req, res) => {
    const { token, password } = req.body;

    if (typeof password !== "string" || password.length < MIN_PASSWORD[kind] || password.length > 200) {
      res.status(400);
      throw new Error(`Use at least ${MIN_PASSWORD[kind]} characters`);
    }

    const row = await findValidToken(token, kind);
    const person = row ? await table(kind).findUnique({ where: { id: row.userId } }) : null;

    if (!row || !person || person.status !== "active") {
      res.status(400);
      throw new Error("This link has expired. Ask for a new one.");
    }

    await table(kind).update({
      where: { id: person.id },
      // The link came to their inbox, so for a business person it also confirms the email.
      data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 }, ...(kind === "merchant_user" && !person.emailVerifiedAt ? { emailVerifiedAt: new Date() } : {}) },
    });
    await markTokenUsed(row.id);

    await audit(req, {
      action: row.purpose === "invite" ? "auth.invite_accepted" : "auth.password_reset",
      merchantId: person.merchantId ?? null,
      actor: { type: kind, id: person.id, fullName: person.fullName },
    });

    res.status(200).json({ message: "Password saved. You can sign in now." });
  }),
});
