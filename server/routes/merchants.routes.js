import { Router } from "express";
import multer from "multer";
import { uploadMerchantDocument } from "../controllers/kyb.controller.js";
import { MAX_FILE_BYTES } from "../services/kyb.service.js";
import {
  createMerchant,
  uploadOwnerIdImage,
  viewOwnerIdImage,
  decideMerchant,
  deleteMerchant,
  deleteMerchantPayoutAccount,
  getMerchant,
  getMerchantAudit,
  getMerchants,
  createMerchantKey,
  revokeMerchantKey,
  setMerchantStatus,
  updateMerchant,
} from "../controllers/merchants.controller.js";
import { allowRoles } from "../middlewares/auth.js";
import { validate, validateId } from "../middlewares/validate.js";
import {
  adminCreateMerchantSchema,
  decisionSchema,
  deleteMerchantSchema,
  statusSchema,
  updateMerchantSchema,
} from "../validators/merchant.validator.js";
import { deleteLimit, getEffectiveLimits, getLimits, saveLimit } from "../controllers/pricing.controller.js";
import { saveLimitSchema } from "../validators/gateways.validator.js";
import { createApiKeySchema, createPayoutAccountSchema } from "../validators/access.validator.js";
import { createMerchantPayoutAccount } from "../controllers/payouts.controller.js";
import merchantUsersRoutes from "./merchantUsers.routes.js";

// /admin/merchants — every staff role can look; compliance makes changes; only a super admin deletes.
const router = Router();
const compliance = allowRoles("super_admin", "compliance");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

router.get("/", getMerchants);
router.post("/", compliance, validate(adminCreateMerchantSchema), createMerchant);

router.post("/:id/documents", validateId("id"), compliance, upload.single("file"), uploadMerchantDocument);
router.post("/:id/owner/id-image", validateId("id"), compliance, upload.single("file"), uploadOwnerIdImage);
router.get("/:id/owner/id-image", validateId("id"), compliance, viewOwnerIdImage);
router.get("/:id", validateId("id"), getMerchant);
router.get("/:id/audit", validateId("id"), getMerchantAudit);
router.patch("/:id", validateId("id"), compliance, validate(updateMerchantSchema), updateMerchant);
router.post("/:id/decision", validateId("id"), compliance, validate(decisionSchema), decideMerchant);
router.post("/:id/status", validateId("id"), compliance, validate(statusSchema), setMerchantStatus);
router.delete("/:id", validateId("id"), allowRoles("super_admin"), validate(deleteMerchantSchema), deleteMerchant);
router.post("/:id/api-keys", validateId("id"), compliance, validate(createApiKeySchema), createMerchantKey);
router.post("/:id/api-keys/:keyId/revoke", validateId("id", "keyId"), compliance, revokeMerchantKey);
router.post("/:id/payout-accounts", validateId("id"), compliance, validate(createPayoutAccountSchema), createMerchantPayoutAccount);
router.delete("/:id/payout-accounts/:accountId", validateId("id", "accountId"), compliance, deleteMerchantPayoutAccount);

// Limits (compliance sets them)
router.get("/:id/limits", validateId("id"), getLimits);
router.get("/:id/limits/effective", validateId("id"), getEffectiveLimits);
router.put("/:id/limits", validateId("id"), compliance, validate(saveLimitSchema), saveLimit);
router.delete("/:id/limits/:currency", validateId("id"), compliance, deleteLimit);

// A business's users: /admin/merchants/:merchantId/users
router.use("/:merchantId/users", validateId("merchantId"), merchantUsersRoutes);

export default router;
