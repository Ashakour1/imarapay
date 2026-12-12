import { z } from "zod";
import { CURRENCIES } from "./gateways.validator.js";

// Manual reconciliation request bodies (/admin/reconciliation). Amounts are in the smallest unit.

const cents = z.number("Send amounts in the smallest unit, e.g. 2500 for $25.00").int().min(0).max(1e13);
const note = z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), z.string().min(3, "Write a few words").max(500).optional());

export const startReconSchema = z.object({
  provider: z.string().trim().min(1, "Choose a gateway").max(40),
  mode: z.enum(["live", "test"]),
  currency: z.enum(CURRENCIES, "Choose a currency"),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day"),
});

export const updateReconSchema = z.object({
  operatorTotal: cents.nullable().optional(),
  operatorCount: z.number().int().min(0).max(1e7).nullable().optional(),
});

export const markReconSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Pick at least one payment").max(5000),
  state: z.enum(["unchecked", "confirmed", "missing", "amount_differs"]),
  operatorAmount: cents.nullable().optional(),
  note,
});

export const closeReconSchema = z.object({ note });
