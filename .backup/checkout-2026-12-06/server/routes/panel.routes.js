import { Router } from "express";
import multer from "multer";
import { createApiKey, getApiKeys, revokeApiKey } from "../controllers/apiKeys.controller.js";
import { getMerchantMe, merchantLogin, merchantLogout, merchantRegister } from "../controllers/auth.controller.js";
import { updateOwnBusiness } from "../controllers/business.controller.js";
import { uploadOwnOwnerIdImage } from "../controllers/merchants.controller.js";
import {
  createPaymentLink,
  getPaymentLinks,
  getProvidersPanel,
  getStatsPanel,
  getTransactionPanel,
  getTransactionsPanel,
} from "../controllers/checkout.controller.js";
import { deleteDocument, getKyb, submitKyb, uploadDocument } from "../controllers/kyb.controller.js";
import { passwordHandlers } from "../controllers/password.controller.js";
import { createPayoutAccount, deletePayoutAccount, getPayoutAccounts, setDefaultPayoutAccount } from "../controllers/payouts.controller.js";
import { requireCsrf, requireMerchant } from "../middlewares/auth.js";
import { forgotPasswordLimiter, merchantLoginLimiter } from "../middlewares/rateLimit.js";
import { validate, validateId } from "../middlewares/validate.js";
import { MAX_FILE_BYTES } from "../services/kyb.service.js";
import { createApiKeySchema, createPayoutAccountSchema, forgotPasswordSchema, resetPasswordSchema } from "../validators/access.validator.js";
import { loginSchema, registerSchema } from "../validators/auth.validator.js";
import { updateOwnBusinessSchema } from "../validators/merchant.validator.js";
import { createPaymentLinkSchema } from "../validators/payments.validator.js";

// Everything the merchant dashboard calls: /panel/*
const router = Router();
const password = passwordHandlers("merchant_user");

// Uploads are held in memory, checked, then saved by the controller. One file, 10 MB max.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

// Open: signing up, in and out, recovering a password, accepting an invite.
router.post("/auth/register", validate(registerSchema), merchantRegister);
router.post("/auth/login", merchantLoginLimiter, validate(loginSchema), merchantLogin);
router.post("/auth/logout", merchantLogout);
router.post("/auth/forgot-password", validate(forgotPasswordSchema), forgotPasswordLimiter, password.forgotPassword);
router.get("/auth/token", password.checkToken);
router.post("/auth/reset-password", validate(resetPasswordSchema), password.resetPassword);

// Signed-in business people only from here down.
router.use(requireMerchant, requireCsrf);

router.get("/me", getMerchantMe);
router.post("/owner/id-image", upload.single("file"), uploadOwnOwnerIdImage);
router.patch("/merchant", validate(updateOwnBusinessSchema), updateOwnBusiness);

// API keys (not for viewers)
router.get("/api-keys", getApiKeys);
router.post("/api-keys", validate(createApiKeySchema), createApiKey);
router.post("/api-keys/:id/revoke", validateId("id"), revokeApiKey);

// Verification documents (owner and admins upload)
router.get("/kyb", getKyb);
router.post("/kyb/documents", upload.single("file"), uploadDocument);
router.delete("/kyb/documents/:id", validateId("id"), deleteDocument);
router.post("/kyb/submit", submitKyb);

// Payout accounts (owner and admins manage)
router.get("/payout-accounts", getPayoutAccounts);
router.post("/payout-accounts", validate(createPayoutAccountSchema), createPayoutAccount);
router.post("/payout-accounts/:id/default", validateId("id"), setDefaultPayoutAccount);
router.delete("/payout-accounts/:id", validateId("id"), deletePayoutAccount);

// Payments
router.get("/stats", getStatsPanel);
router.get("/transactions", getTransactionsPanel);
router.get("/transactions/:id", getTransactionPanel);
router.get("/providers", getProvidersPanel);
router.get("/payment-links", getPaymentLinks);
router.post("/payment-links", validate(createPaymentLinkSchema), createPaymentLink);

export default router;
