import { Router } from "express";
import { getCheckout, payCheckout } from "../controllers/checkout.controller.js";
import { perIpLimiter } from "../middlewares/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import { payCheckoutSchema } from "../validators/payments.validator.js";

// The hosted payment page (panel /c/:id) calls these. There's no sign-in: the long random
// checkout id is what grants access, like a private link.
const router = Router();

router.get("/:id", perIpLimiter({ max: 600 }), getCheckout); // the page asks every 2 seconds while waiting
router.post("/:id/pay", perIpLimiter({ max: 20, keyOf: (req) => req.params.id }), validate(payCheckoutSchema), payCheckout);

export default router;
