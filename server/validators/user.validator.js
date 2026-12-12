import { z } from "zod";
import { email, fullName, notEmpty, password, staffRole } from "./common.js";

// POST /admin/staff — a super admin adds a staff member with a temporary password.
export const createUserSchema = z.object({
  fullName,
  email,
  role: staffRole.default("support"),
  temporaryPassword: password(12),
});

// PATCH /admin/staff/:id
export const updateUserSchema = z
  .object({
    fullName,
    role: staffRole,
  })
  .partial()
  .refine(notEmpty, "Send at least one field to change");
