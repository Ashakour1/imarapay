import { z } from "zod";
import { email } from "./common.js";

// Step 2 and 3 request bodies.

// POST /auth/forgot-password
export const forgotPasswordSchema = z.object({ email });

// POST /auth/reset-password — the password length is checked per audience in the controller.
export const resetPasswordSchema = z.object({
  token: z.string().min(20, "This link is broken").max(200),
  password: z.string().max(200),
});

// POST /panel/api-keys
export const createApiKeySchema = z.object({
  name: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "Default key"), z.string().max(60)),
  mode: z.enum(["test", "live"]),
});

// POST /panel/payout-accounts — a bank account or a mobile wallet.
const CURRENCIES = ["USD", "KES", "UGX", "TZS", "RWF", "ETB", "SOS"];
const WALLETS = ["evc_plus", "zaad", "sahal", "mpesa", "airtel_money", "mtn_momo"];

export const createPayoutAccountSchema = z
  .object({
    type: z.enum(["bank", "mobile_wallet"]),
    currency: z.enum(CURRENCIES, "Choose a currency"),
    accountName: z.string().trim().min(2, "Enter the name on the account").max(120),
    // Spaces and dashes are removed; what's left must be 4 to 34 digits or letters.
    accountNumber: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().regex(/^\+?[0-9A-Za-z]{4,34}$/, "Enter a valid account or phone number")),
    bankName: z.string().trim().max(120).optional(),
    walletProvider: z.enum(WALLETS).optional(),
    isDefault: z.boolean().default(false),
  })
  .refine((d) => d.type !== "bank" || (d.bankName && d.bankName.length >= 2), { message: "Enter the bank's name", path: ["bankName"] })
  .refine((d) => d.type !== "mobile_wallet" || d.walletProvider, { message: "Choose the wallet", path: ["walletProvider"] });

// POST /admin/documents/:id/review
export const reviewDocumentSchema = z
  .object({
    status: z.enum(["approved", "rejected"]),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((d) => d.status === "approved" || (d.note && d.note.length >= 3), { message: "Tell the business what's wrong", path: ["note"] });

// POST /admin/payout-accounts/:id/verify
export const verifyPayoutSchema = z.object({ verified: z.boolean() });

// POST /panel/payouts — amount in cents
export const createPayoutSchema = z.object({
  mode: z.enum(["test", "live"]),
  currency: z.enum(CURRENCIES, "Choose a currency"),
  amount: z.number("Enter an amount").int("Enter an amount in cents").positive("Enter an amount above zero"),
});

// POST /admin/payouts/:id/paid and /reject
export const payPayoutSchema = z.object({ reference: z.string().trim().min(2, "Enter the transfer reference").max(100) });
export const rejectPayoutSchema = z.object({ reason: z.string().trim().min(3, "Say why, so the business knows").max(300) });
