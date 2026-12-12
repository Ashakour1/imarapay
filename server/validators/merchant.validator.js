import { z } from "zod";
import { businessType, country, email, fullName, notEmpty, optionalText, optionalUrl, password } from "./common.js";

// The integration options ImaraPay can give a business. Each transaction records which one it came through.
export const INTEGRATIONS = { api: "API integration", hosted_checkout: "Hosted checkout", payment_links: "Payment links" };

// Empty means the owner has not given an ID type yet.
const ownerIdType = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.enum(["national_id", "passport"], "Choose a national ID or a passport").nullable().optional(),
);

// POST /panel/auth/register — a business signs itself up with its owner.
export const createMerchantSchema = z.object({
  legalName: z.string().trim().min(2, "Legal name is too short").max(200),
  tradingName: optionalText(),
  country,
  businessType,
  registrationNo: optionalText(100),
  website: optionalUrl,
  owner: z.object({
    fullName,
    email,
    phone: optionalText(30),
    idType: ownerIdType,
    idNumber: optionalText(40),
    password: password(),
  }),
});

// POST /admin/merchants — staff add a business. No password = the owner is invited.
export const adminCreateMerchantSchema = z.object({
  legalName: z.string().trim().min(2, "Legal name is too short").max(200),
  tradingName: optionalText(),
  country,
  businessType,
  registrationNo: optionalText(100),
  ownerName: fullName,
  ownerEmail: email,
  ownerPhone: optionalText(30),
  ownerIdType,
  ownerIdNumber: optionalText(40),
  temporaryPassword: z.preprocess((v) => (v === "" ? undefined : v), password().optional()),
});

// PATCH /admin/merchants/:id — staff edit business details and the plan.
export const updateMerchantSchema = z
  .object({
    tierCode: z.string().trim().min(1).max(40),
    legalName: z.string().trim().min(2, "Legal name is too short").max(200),
    tradingName: optionalText(),
    country,
    businessType,
    registrationNo: optionalText(100),
    website: optionalUrl,
    integrations: z
      .array(z.enum(Object.keys(INTEGRATIONS), "Unknown integration option"))
      .min(1, "Give the business at least one integration option")
      .transform((list) => [...new Set(list)]),
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change");

// PATCH /panel/merchant — the business edits its own details (country is fixed).
export const updateOwnBusinessSchema = z
  .object({
    legalName: z.string().trim().min(2, "Legal name is too short").max(200),
    tradingName: optionalText(),
    businessType,
    registrationNo: optionalText(100),
    website: optionalUrl,
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change");

// POST /admin/merchants/:id/decision — approve or reject verification.
export const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: optionalText(1000),
  })
  .refine((d) => d.decision === "approve" || (d.note && d.note.length >= 3), {
    message: "Tell the business what to fix",
    path: ["note"],
  });

// POST /admin/merchants/:id/status — suspend or reactivate.
export const statusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().min(3, "Give a reason").max(1000),
});

// DELETE /admin/merchants/:id — the legal name must be typed to confirm.
export const deleteMerchantSchema = z.object({
  confirm: z.string().trim().min(1, "Type the business name to confirm"),
});
