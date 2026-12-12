import { Router } from "express";
import { createMerchantUser, deleteMerchantUser, updateMerchantUser } from "../controllers/merchantUsers.controller.js";
import { allowRoles } from "../middlewares/auth.js";
import { validate, validateId } from "../middlewares/validate.js";
import { addMerchantUserSchema, updateMerchantUserSchema } from "../validators/merchantUser.validator.js";

// /admin/merchants/:merchantId/users — compliance manages a business's users.
// mergeParams lets these routes read :merchantId.
const router = Router({ mergeParams: true });

router.use(allowRoles("super_admin", "compliance"));

router.post("/", validate(addMerchantUserSchema), createMerchantUser);
router.patch("/:id", validateId("id"), validate(updateMerchantUserSchema), updateMerchantUser);
router.delete("/:id", validateId("id"), deleteMerchantUser);

export default router;
