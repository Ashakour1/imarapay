import { Router } from "express";
import { createPaymentLink, deactivatePaymentLink, getPaymentLinks } from "../../controllers/paymentLinks/paymentLinks.controller.js";
import { validate } from "../../middlewares/validate.js";
import { createPaymentLinkSchema } from "../../validators/console.validator.js";

// Payment links: a checkout page made in the dashboard, to share. Mounted at /panel/payment-links,
// after the dashboard's sign-in checks. Needs the "payment_links" integration option to make one.
const router = Router();

router.get("/", getPaymentLinks);
router.post("/", validate(createPaymentLinkSchema), createPaymentLink);
router.post("/:id/deactivate", deactivatePaymentLink);

export default router;
