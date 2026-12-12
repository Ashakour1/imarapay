import { z } from "zod";

// Website contact form (POST /public/contact) and staff updates (PATCH /admin/messages/:id).

const optional = (max) => z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), z.string().max(max).optional());

export const contactSchema = z.object({
  first_name: z.string("Enter your first name").trim().min(1, "Enter your first name").max(80),
  last_name: z.string("Enter your last name").trim().min(1, "Enter your last name").max(80),
  email: z.string("Enter your email").trim().toLowerCase().email("Enter a valid email").max(200),
  company: optional(160),
  country: optional(60),
  volume: optional(60),
  message: z.string("Write your message").trim().min(10, "Tell us a little more (at least 10 characters)").max(5000),
  website: optional(200), // honeypot: people never fill it in, bots do
});

export const updateMessageSchema = z.object({
  status: z.enum(["new", "in_progress", "done"]).optional(),
  staff_note: z.string().trim().max(2000).nullable().optional(),
  assign_to_me: z.boolean().optional(),
});
