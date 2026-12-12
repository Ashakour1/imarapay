import { z } from "zod";
import { CURRENCIES } from "./gateways.validator.js";

// Step 5 request bodies: checkout sessions (API and payment links) and the hosted page.
// Amounts are whole numbers in the smallest unit: 2500 = $25.00.

const amount = z.number("Send amount as a number in the smallest unit, e.g. 2500 for $25.00").int("Amount must be a whole number of cents").min(1).max(1e11);
const url = z.url("Use a full address starting with https://").max(2000);
const metadata = z
  .record(z.string().max(40), z.union([z.string().max(500), z.number(), z.boolean()]))
  .refine((m) => Object.keys(m).length <= 20, "At most 20 metadata keys")
  .default({});

// POST /v1/checkout/sessions — a business's server asks for a hosted payment page.
export const createSessionSchema = z.object({
  amount,
  currency: z.enum(CURRENCIES, "Unsupported currency"),
  description: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(100).optional(),
  methods: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  successUrl: url.optional(),
  cancelUrl: url.optional(),
  metadata,
  expiresInMinutes: z.number().int().min(5, "At least 5 minutes").max(60 * 24 * 7, "At most 7 days").default(60),
});

// POST /panel/payment-links — the same, made in the dashboard (no website needed).
export const createPaymentLinkSchema = z.object({
  mode: z.enum(["test", "live"]),
  amount,
  currency: z.enum(CURRENCIES, "Choose a currency"),
  description: z.string().trim().min(2, "Say what the payment is for").max(200),
  reference: z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), z.string().max(100).optional()),
  methods: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

// POST /checkout/:id/pay — the customer on the hosted page.
export const payCheckoutSchema = z.object({
  method: z.string().trim().min(1, "Choose how to pay").max(40),
  phone: z.string().trim().min(6, "Enter your phone number").max(30),
});
