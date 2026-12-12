import { z } from "zod";

// Building blocks shared by the validators.

// Empty text from a form ("" or "   ") becomes null, so the database stores "no value".
const trimOrNull = (v) => (typeof v === "string" ? v.trim() || null : v);

export const fullName = z.string().trim().min(2, "Name is too short").max(100);
export const email = z.string().trim().toLowerCase().email("Enter a valid email");
export const password = (min = 10) => z.string().min(min, `The password needs at least ${min} characters`).max(200);

// Optional text: missing, "", or null all mean "no value".
export const optionalText = (max = 200) => z.preprocess(trimOrNull, z.string().max(max).nullable().optional());

export const optionalUrl = z.preprocess(
  trimOrNull,
  z.url("Enter a full website address, like https://shop.so").nullable().optional(),
);

export const country = z.string().trim().toUpperCase().length(2, "Use a 2-letter country code, like SO");
export const businessType = z.enum(["sole_trader", "company", "ngo"]);
export const staffRole = z.enum(["super_admin", "compliance", "finance", "support"]);

// "Send at least one field" for PATCH bodies.
export const notEmpty = (data) => Object.keys(data).length > 0;
