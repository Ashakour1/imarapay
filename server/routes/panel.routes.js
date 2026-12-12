import { Router } from "express";
import multer from "multer";
import { createCustomer, deleteCustomer, getCustomer, getCustomerSummary, getCustomers, updateCustomer } from "../controllers/customers.controller.js";
import { createApiKey, getApiKeys, revokeApiKey } from "../controllers/apiKeys.controller.js";
import { exportBalancePanel, exportTransactionsPanel } from "../controllers/exports.controller.js";
import { getMerchantMe, merchantLogin, merchantLogout, merchantRegister } from "../controllers/auth.controller.js";
import { updateOwnBusiness } from "../controllers/business.controller.js";
import { uploadOwnOwnerIdImage } from "../controllers/merchants.controller.js";
import { createPayoutPanel, getBalancePanel, getReportPanel, getStatsPanel, getTransactionPanel, getTransactionsPanel } from "../controllers/transactions.controller.js";
import { deleteDocument, getKyb, submitKyb, uploadDocument } from "../controllers/kyb.controller.js";
import { passwordHandlers } from "../controllers/password.controller.js";
import { createPayoutAccount, deletePayoutAccount, getPayoutAccounts, setDefaultPayoutAccount } from "../controllers/payouts.controller.js";
import { pauseChangesInMaintenance, requireCsrf, requireMerchant } from "../middlewares/auth.js";
import { forgotPasswordLimiter, merchantLoginLimiter } from "../middlewares/rateLimit.js";
import { validate, validateId } from "../middlewares/validate.js";
import { MAX_FILE_BYTES } from "../services/kyb.service.js";
import { createApiKeySchema, createPayoutAccountSchema, createPayoutSchema, forgotPasswordSchema, resetPasswordSchema } from "../validators/access.validator.js";
import { loginSchema, registerSchema } from "../validators/auth.validator.js";
import { customerSchema } from "../validators/payments.validator.js";
import { updateOwnBusinessSchema } from "../validators/merchant.validator.js";
import { changeEmail, changePassword, getProfile, getTeam, inviteTeammate, removeTeammate, resendInvite, resendVerification, updateProfile, updateTeammate, verifyEmail } from "../controllers/account.controller.js";
import { createWebhook, deleteWebhook, getWebhook, getWebhooks, retryDelivery, revealWebhookSecret, rollWebhookSecret, testWebhook, updateWebhook } from "../controllers/webhooks.controller.js";
import paymentLinksRoutes from "./paymentLinks/paymentLinks.routes.js";
import { changeEmailSchema, changePasswordSchema, createWebhookSchema, inviteSchema, profileSchema, updateTeammateSchema, updateWebhookSchema } from "../validators/console.validator.js";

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
router.post("/auth/verify-email", verifyEmail); // the link in the confirmation email

// Signed-in business people only from here down.
router.use(requireMerchant, requireCsrf, pauseChangesInMaintenance);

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
router.get("/balance", getBalancePanel);
router.get("/reports", getReportPanel);
router.get("/exports/transactions", exportTransactionsPanel);
router.get("/exports/balance", exportBalancePanel);
router.post("/payouts", validate(createPayoutSchema), createPayoutPanel); // owner and admins
router.get("/transactions", getTransactionsPanel);
router.get("/transactions/:id", getTransactionPanel);

// Customers (viewers read only, owner and admins delete)
router.get("/customers", getCustomers);
router.get("/customers/summary", getCustomerSummary);
router.post("/customers", validate(customerSchema), createCustomer);
router.get("/customers/:id", getCustomer);
router.patch("/customers/:id", validate(customerSchema), updateCustomer);
router.delete("/customers/:id", deleteCustomer);

// Team (everyone sees it; the owner and admins change it)
router.get("/team", getTeam);
router.post("/team", validate(inviteSchema), inviteTeammate);
router.patch("/team/:id", validateId("id"), validate(updateTeammateSchema), updateTeammate);
router.delete("/team/:id", validateId("id"), removeTeammate);
router.post("/team/:id/resend", validateId("id"), resendInvite);

// The signed-in person's own profile
router.get("/profile", getProfile);
router.patch("/profile", validate(profileSchema), updateProfile);
router.post("/profile/password", validate(changePasswordSchema), changePassword);
router.post("/profile/email", validate(changeEmailSchema), changeEmail);
router.post("/profile/verify-email", resendVerification);

// Webhooks (not viewers)
router.get("/webhooks", getWebhooks);
router.post("/webhooks", validate(createWebhookSchema), createWebhook);
router.get("/webhooks/:id", getWebhook);
router.patch("/webhooks/:id", validate(updateWebhookSchema), updateWebhook);
router.delete("/webhooks/:id", deleteWebhook);
router.get("/webhooks/:id/secret", revealWebhookSecret);
router.post("/webhooks/:id/roll-secret", rollWebhookSecret);
router.post("/webhooks/:id/test", testWebhook);
router.post("/webhook-deliveries/:id/retry", retryDelivery);

// Payment links: a checkout page to share (not viewers)
router.use("/payment-links", paymentLinksRoutes);

export default router;
