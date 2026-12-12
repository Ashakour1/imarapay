import { Router } from "express";
import { getCheckoutPage, payCheckout } from "../../controllers/checkout/checkout.controller.js";
import { perIpLimiter } from "../../middlewares/rateLimit.js";
import { validate } from "../../middlewares/validate.js";
import { payCheckoutSchema } from "../../validators/payments.validator.js";

// The hosted payment page: /checkout/*. Opened by customers, no sign-in.
const router = Router();

// At most 10 tries per page per IP in 15 minutes, so the page can't be used to spam phones.
const perPage = perIpLimiter({ max: 10, keyOf: (req) => req.params.id });

router.get("/:id", getCheckoutPage);
router.post("/:id/pay", perPage, validate(payCheckoutSchema), payCheckout);

export default router;
