import { z } from "zod";
import { country, notEmpty, optionalText } from "./common.js";
import { GATEWAYS } from "../services/payments.service.js";

// Step 4 request bodies: gateways, commissions, credentials, pricing, plans and limits.
// Money is always a whole number in the smallest unit (cents).

export const CURRENCIES = ["USD", "KES", "UGX", "TZS", "RWF", "ETB", "SOS"];

const currency = z.enum(CURRENCIES, "Choose a currency");
const cents = z.number("Enter an amount").int("Use whole cents").min(0, "Can't be negative").max(1e12);
const bps = z.number("Enter a percentage").int().min(0).max(10000, "Can't be more than 100%");
const providerType = z.enum(["mobile_money", "card"], "Choose Mobile money or Card"); // the checkout page groups gateways by this
const connector = z.enum(Object.keys(GATEWAYS), "Choose how ImaraPay connects to it");
const logo = z.preprocess((v) => (typeof v === "string" ? v.trim() || null : v), z.string().regex(/^\/[\w./-]+$/, "Use a path like /logos/evcplus.webp").max(200).nullable().optional());

// POST /admin/gateways — a new provider, with its starting rates.
export const createGatewaySchema = z.object({
  code: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Lowercase letters, numbers and _ only, starting with a letter"),
  name: z.string().trim().min(2).max(60),
  operator: z.string().trim().min(2).max(100),
  country,
  type: providerType,
  currencies: z.array(currency).min(1, "Pick at least one currency"),
  logo,
  connector: connector.default("sandbox"),
  commissionBps: bps.default(0), // what the operator charges us
  feeBps: bps.default(0), // what businesses pay us by default
});

// PATCH /admin/gateways/:code/details — name and look.
export const updateGatewayDetailsSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    operator: z.string().trim().min(2).max(100),
    country,
    type: providerType,
    logo,
    connector,
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change");

// PATCH /admin/gateways/:code — availability, currencies and payment size.
export const updateGatewaySchema = z
  .object({
    status: z.enum(["active", "maintenance", "disabled"]),
    testEnabled: z.boolean(),
    liveEnabled: z.boolean(),
    currencies: z.array(currency).min(1, "Pick at least one currency"),
    minAmount: cents.min(1, "The minimum must be at least 1"),
    maxAmount: cents.nullable(),
    imarapayFeeEnabled: z.boolean(),
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change")
  .refine((d) => d.minAmount === undefined || d.maxAmount == null || d.maxAmount >= d.minAmount, {
    message: "The maximum must be at least the minimum",
    path: ["maxAmount"],
  });

// POST /admin/gateways/:code/commissions — a new operator rate from a date.
export const createCommissionSchema = z.object({
  percentBps: bps,
  fixedAmount: cents.default(0),
  minAmount: cents.default(0),
  maxAmount: cents.nullable().optional(),
  currency: z.preprocess((v) => (v === "" ? null : v), currency.nullable().optional()),
  validFrom: z.preprocess((v) => (v ? new Date(v) : undefined), z.date("Enter a valid date").optional()),
  note: optionalText(300),
});

// PUT /admin/gateways/:code/accounts/:mode — merchant number and secrets.
// Leaving out `credentials` keeps the stored secrets; {} removes them.
export const saveAccountSchema = z.object({
  merchantCode: z.preprocess((v) => (typeof v === "string" ? v.trim() || null : v), z.string().max(100).nullable()),
  credentials: z
    .record(z.string().trim().regex(/^[A-Za-z][\w.-]{0,40}$/, "Secret names: letters, numbers, _ . -"), z.string().max(4000))
    .optional(),
});

// POST /admin/pricing and PATCH /admin/pricing/:id
const feeFields = {
  percentBps: bps,
  fixedAmount: cents.default(0),
  minFee: cents.default(0),
  maxFee: cents.nullable().optional(),
  note: optionalText(300),
};
const maxAboveMin = (d) => d.maxFee == null || d.minFee === undefined || d.maxFee >= d.minFee;

export const createFeeRuleSchema = z
  .object({
    merchantId: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable().optional()),
    method: z.string().trim().min(1, "Choose a gateway"),
    currency: z.preprocess((v) => (v === "" ? null : v), currency.nullable().optional()),
    ...feeFields,
  })
  .refine(maxAboveMin, { message: "The maximum fee must be at least the minimum", path: ["maxFee"] });

export const updateFeeRuleSchema = z
  .object(feeFields)
  .partial()
  .refine(notEmpty, "Send at least one field to change")
  .refine(maxAboveMin, { message: "The maximum fee must be at least the minimum", path: ["maxFee"] });

// PUT /admin/merchants/:id/limits — one currency's caps; null = no limit.
export const saveLimitSchema = z
  .object({
    currency,
    maxPerTransaction: cents.min(1).nullable(),
    maxDailyVolume: cents.min(1).nullable(),
    maxDailyCount: z.number().int().min(1).max(1e7).nullable(),
    note: optionalText(300),
  })
  .refine((d) => d.maxPerTransaction !== null || d.maxDailyVolume !== null || d.maxDailyCount !== null, "Set at least one limit, or remove it instead");
