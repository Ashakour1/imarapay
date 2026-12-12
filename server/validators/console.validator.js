import { z } from "zod";
import { email, fullName, password } from "./common.js";
import { CURRENCIES } from "./gateways.validator.js";
import { EVENT_TYPES } from "../services/webhooks.service.js";

// Bodies for the business dashboard's team, profile, webhooks and payment links,
// and the admin console's refunds, balance changes and blocklist. Amounts are in the smallest unit (cents).

const mode = z.enum(["test", "live"]);
const currency = z.enum(CURRENCIES, "Choose a currency");
const reason = z.string().trim().min(3, "Say why, in a few words").max(300);
const optionalText = (max) => z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), z.string().max(max).optional());

// ─────────── Business dashboard ───────────

const teamRole = z.enum(["admin", "developer", "viewer"], "Choose a role");

export const inviteSchema = z.object({ fullName, email, role: teamRole });

export const updateTeammateSchema = z
  .object({ role: teamRole.optional(), status: z.enum(["active", "suspended"]).optional() })
  .refine((b) => b.role || b.status, "Send a role or a status");

export const profileSchema = z
  .object({ fullName: fullName.optional(), phone: z.preprocess((v) => (typeof v === "string" ? v.trim() || null : v), z.string().max(30).nullable().optional()) })
  .refine((b) => Object.keys(b).length, "Send at least one field to change");

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password").max(200), newPassword: password() });

export const changeEmailSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password").max(200), email });

const events = z.array(z.enum(["*", ...EVENT_TYPES])).min(1, "Pick at least one event").max(10);

export const createWebhookSchema = z.object({
  url: z.url({ protocol: /^https?$/, error: "Enter a full URL, like https://yourshop.so/webhooks/imarapay" }).max(500),
  mode,
  description: optionalText(200),
  events,
});

export const updateWebhookSchema = z
  .object({ url: createWebhookSchema.shape.url.optional(), description: optionalText(200), events: events.optional(), enabled: z.boolean().optional() })
  .refine((b) => Object.keys(b).length, "Send at least one field to change");

export const createPaymentLinkSchema = z.object({
  mode,
  amount: z.number("Enter an amount").int("Enter the amount in cents").positive("Enter an amount above zero").max(1e11),
  currency,
  description: z.string().trim().min(1, "Say what the payment is for").max(200),
  reference: optionalText(100),
  expiresInDays: z.number().int().min(1, "At least 1 day").max(30, "At most 30 days").default(7),
});

// ─────────── Admin console ───────────

export const refundSchema = z.object({ amount: z.number().int().positive("Enter an amount above zero").optional(), reason });

export const adjustmentSchema = z.object({
  mode,
  currency,
  amount: z.number("Enter an amount").int("Enter the amount in cents").refine((n) => n !== 0, "Enter an amount other than zero"),
  reason,
});

export const decideSchema = z.object({ approve: z.boolean() });

export const blockSchema = z.object({ kind: z.enum(["phone", "email", "ip"], "Choose what to block"), value: z.string().trim().min(3).max(200), note: optionalText(300) });
