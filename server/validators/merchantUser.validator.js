import { z } from "zod";
import { email, fullName, notEmpty, password } from "./common.js";

// Merchant users are managed by ImaraPay staff: /admin/merchants/:merchantId/users

// "owner" can't be given when adding someone: a business gets its owner when it's created,
// and ownership only moves with an explicit change of role on an existing user.
const newUserRole = z.enum(["admin", "developer", "viewer"]);

// POST /admin/merchants/:merchantId/users — add a person to a business.
// No password = invited (they set one when invite emails arrive in step 2).
export const addMerchantUserSchema = z.object({
  fullName,
  email,
  role: newUserRole.default("developer"),
  temporaryPassword: z.preprocess((v) => (v === "" ? undefined : v), password().optional()),
});

// PATCH /admin/merchants/:merchantId/users/:id — role "owner" moves ownership to this person.
export const updateMerchantUserSchema = z
  .object({
    fullName,
    role: z.enum(["owner", "admin", "developer", "viewer"]),
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change");
