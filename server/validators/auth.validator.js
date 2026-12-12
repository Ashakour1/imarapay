import { z } from "zod";
import { createMerchantSchema } from "./merchant.validator.js";

// POST /admin/auth/login and /panel/auth/login
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(200),
});

// POST /panel/auth/register — same as creating a merchant with its owner.
export const registerSchema = createMerchantSchema;
