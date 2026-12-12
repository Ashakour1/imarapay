import { Router } from "express";
import { requireApiKey } from "../../middlewares/apiKey.js";
import { idempotent } from "../../middlewares/idempotency.js";
import { perIpLimiter } from "../../middlewares/rateLimit.js";
import { validate } from "../../middlewares/validate.js";
import { createCheckoutSchema, createPaymentSchema } from "../../validators/payments.validator.js";
import { createCheckoutSession, createPayment, getCheckoutSession, getTransaction, getTransactions } from "../../controllers/api/payments.controller.js";

// The API we give businesses, mounted at /v1. Their servers call it with a secret key:
//   Authorization: Bearer sk_test_…   (test: the sandbox)
//   Authorization: Bearer sk_live_…   (live: real payments)
// Businesses build on these URLs, so don't change or remove one: add new ones instead.
const router = Router();

router.use(requireApiKey);

// Limits per API key: 300 prompts a minute, and 10 to the same phone in 15 minutes (no spamming a customer).
const perKey = perIpLimiter({ max: 300, windowMs: 60 * 1000, keyOf: (req) => req.apiKey.id });
const perPhone = perIpLimiter({ max: 10, keyOf: (req) => `${req.apiKey.id}|${String(req.body?.phone ?? "").replace(/\D/g, "")}` });

router.post("/payments", perKey, idempotent, validate(createPaymentSchema), perPhone, createPayment); // send a payment prompt
router.get("/transactions", getTransactions);
router.get("/transactions/:id", getTransaction);
router.post("/checkout/sessions", perKey, idempotent, validate(createCheckoutSchema), createCheckoutSession); // a hosted payment page
router.get("/checkout/sessions/:id", getCheckoutSession);

export default router;
