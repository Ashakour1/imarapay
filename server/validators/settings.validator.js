import { z } from "zod";
import { email } from "./common.js";
import { INTEGRATIONS } from "./merchant.validator.js";

// One schema per section of Admin › Settings. Every field is optional: send only what changed.

const text = (max) => z.string().trim().max(max);

export const settingsSchemas = {
  company: z.object({
    platformName: text(60).min(1, "Give the platform a name").optional(),
    legalName: text(120).min(1, "Give the company's legal name").optional(),
    supportEmail: email.optional(),
    supportPhone: text(30).optional(),
    website: z.url({ protocol: /^https?$/, error: "Enter a full address, like https://getimarapay.com" }).optional(),
  }),

  email: z
    .object({
      mode: z.enum(["log_only", "smtp", "env"]).optional(),
      host: text(200).optional(),
      port: z.coerce.number().int().min(1).max(65535).optional(),
      secure: z.boolean().optional(),
      username: text(200).optional(),
      password: z.string().max(500).optional(), // "" keeps the saved one
      fromName: text(80).min(1, "Give a sender name").optional(),
      fromAddress: email.optional(),
      replyTo: z.union([email, z.literal("")]).optional(),
    })
    .refine((b) => b.mode !== "env" || Boolean(process.env.SMTP_URL), { message: "SMTP_URL isn't set in the server's .env", path: ["mode"] }),

  payments: z.object({
    checkoutHours: z.coerce.number().int().min(1, "At least 1 hour").max(168, "At most 7 days (168 hours)").optional(),
    defaultIntegrations: z
      .array(z.enum(Object.keys(INTEGRATIONS)))
      .min(1, "Give new businesses at least one integration option")
      .transform((a) => [...new Set(a)])
      .optional(),
    approvalAbove: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().int().min(0)).optional(), // smallest unit
  }),

  signups: z.object({ open: z.boolean().optional() }),

  notices: z.object({
    announcement: text(300).optional(),
    tone: z.enum(["info", "warning"]).optional(),
    maintenance: z.boolean().optional(),
    maintenanceMessage: text(300).optional(),
  }),
};

export const testEmailSchema = z.object({ to: email });
