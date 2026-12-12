import { z } from "zod";
import { CURRENCIES } from "./gateways.validator.js";
import { DECIMALS, toMinor } from "../utils/money.js";
import { optionalText } from "./common.js";

// The API takes amounts in dollars (0.10 = 10 cents). We store cents, so the amount is turned into cents here.

const amount = z.number("Send amount as a number, e.g. 0.10 for 10 cents or 25 for $25.00").positive("Amount must be more than 0").max(1e9);
const metadata = z
  .record(z.string().max(40), z.union([z.string().max(500), z.number(), z.boolean()]))
  .refine((m) => Object.keys(m).length <= 20, "At most 20 metadata keys")
  .default({});

// POST /v1/payments — a business's server sends a payment prompt to a customer's phone.
export const createPaymentSchema = z.object({
  amount,    
  currency: z.enum(CURRENCIES, "Unsupported currency"),
  method: z.string("Choose a payment method, e.g. evc_plus").trim().min(1, "Choose a payment method").max(40),
  phone: z.string("Send the customer's phone number").trim().min(1, "Send the customer's phone number").max(30),
  description: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(100).optional(),
  metadata,
  customer: z.object({ name: z.string().trim().max(100).optional(), email: z.email().max(200).optional() }).default({}),
})
  .refine((b) => toMinor(b.amount, b.currency) / 10 ** (DECIMALS[b.currency] ?? 2) === b.amount, {
    path: ["amount"],
    message: "Too many decimal places, e.g. use 0.10, not 0.105",
  })
  .transform((b) => ({ ...b, amount: toMinor(b.amount, b.currency) }));

// POST /v1/checkout/sessions — a hosted page where the customer picks a wallet and pays.
const pageUrl = z.url({ protocol: /^https?$/, error: "Send a full http(s) URL" }).max(2000).optional();

export const createCheckoutSchema = z.object({
  amount,
  currency: z.enum(CURRENCIES, "Unsupported currency"),
  description: z.string().trim().max(200).optional(),
  // Optional: what's being bought, shown on the page. Image is a public https URL.
  product: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(500).optional(),
      image: z.url({ protocol: /^https$/, error: "Send a full https URL for the image" }).max(2000).optional(),
      quantity: z.number("Send the quantity as a whole number").int("Send the quantity as a whole number").min(1).max(999).default(1),
    })
    .optional(),
  terms: z.string().trim().min(1, "Write the terms, or leave terms out").max(1000).optional(), // e.g. "Non-refundable"
  termsUrl: pageUrl, // a link to the full terms
  reference: z.string().trim().max(100).optional(),
  methods: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  successUrl: pageUrl,
  cancelUrl: pageUrl,
  metadata,
})
  .refine((b) => toMinor(b.amount, b.currency) / 10 ** (DECIMALS[b.currency] ?? 2) === b.amount, {
    path: ["amount"],
    message: "Too many decimal places, e.g. use 0.10, not 0.105",
  })
  // amount is the total for all items, so it must split evenly into the unit price.
  .refine((b) => !b.product || toMinor(b.amount, b.currency) % b.product.quantity === 0, {
    path: ["amount"],
    message: "amount is the total (unit price × quantity), so it must divide evenly by the quantity",
  })
  .transform((b) => ({ ...b, amount: toMinor(b.amount, b.currency) }));

// Card details from the hosted page. Only the brand and last 4 digits are kept after this.
const luhn = (digits) => [...digits].reverse().reduce((sum, d, i) => sum + (i % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][d] : Number(d)), 0) % 10 === 0;
const notExpired = (mmyy) => {
  const [mm, yy] = mmyy.split("/").map(Number);
  return mm >= 1 && mm <= 12 && new Date(2000 + yy, mm) > new Date();
};
const card = z.object({
  number: z.string("Enter your card number").transform((v) => v.replace(/[\s-]/g, "")).refine((v) => /^\d{12,19}$/.test(v) && luhn(v), "Check your card number"),
  expiry: z.string("Enter the expiry date").trim().regex(/^\d{2}\/\d{2}$/, "Use MM/YY for the expiry date").refine(notExpired, "This card has expired"),
  cvc: z.string("Enter the CVC").trim().regex(/^\d{3,4}$/, "Check the CVC"),
});

// POST /checkout/:id/pay — the customer on the hosted page. The phone is also the wallet the prompt goes to.
export const payCheckoutSchema = z.object({
  method: z.string("Choose how to pay").trim().min(1, "Choose how to pay").max(40),
  name: z.string("Enter your full name").trim().min(2, "Enter your full name").max(100),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() || null : v), z.email("Enter a valid email").max(200).nullable().optional()),
  phone: z.string("Enter your phone number").trim().min(1, "Enter your phone number").max(30),
  address: optionalText(200),
  city: optionalText(100),
  country: optionalText(60),
  card: card.optional(), // only for card gateways
  acceptTerms: z.boolean().optional(), // ticked "I agree to the terms", when the page has terms
});

// POST/PATCH /panel/customers — empty name or email clears it; an empty phone is ignored.
export const customerSchema = z.object({
  name: optionalText(120),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() || null : v), z.email("Enter a valid email").max(200).nullable().optional()),
  phone: z.string().trim().max(30).optional(),
});
