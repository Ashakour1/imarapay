import { Router } from "express";
import { createSessionApi, getSessionApi, getTransactionApi, listTransactionsApi } from "../controllers/checkout.controller.js";
import { requireApiKey } from "../middlewares/apiKey.js";
import { idempotent } from "../middlewares/idempotency.js";
import { validate } from "../middlewares/validate.js";
import { createSessionSchema } from "../validators/payments.validator.js";

// The public API, called by businesses' own servers with a secret key:
//   Authorization: Bearer sk_test_…
// Test keys use the sandbox; live keys take real payments.
const router = Router();

router.use(requireApiKey);

// Hosted checkout: create a page, then send the customer to its `url`.
router.post("/checkout/sessions", idempotent, validate(createSessionSchema), createSessionApi);
router.get("/checkout/sessions/:id", getSessionApi);

// Payments
router.get("/transactions", listTransactionsApi);
router.get("/transactions/:id", getTransactionApi);

export default router;
