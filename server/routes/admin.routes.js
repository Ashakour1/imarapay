import { Router } from "express";
import { getStaffMe, staffLogin, staffLogout } from "../controllers/auth.controller.js";
import { getAudit, getEmail, getEmails, getPaymentStats, getStats } from "../controllers/admin.controller.js";
import { exportTransactionsAdmin } from "../controllers/exports.controller.js";
import { cancelTransaction, getAllTransactions, getAnyTransaction } from "../controllers/adminPayments.controller.js";
import { reviewDocument, viewDocumentFile } from "../controllers/kyb.controller.js";
import {
  disableMerchantUser,
  enableMerchantUser,
  getAllMerchantUsers,
  sendAccessEmail,
  signOutMerchantUser,
} from "../controllers/merchantUsers.controller.js";
import { passwordHandlers } from "../controllers/password.controller.js";
import { getAllPayouts, markPayoutPaid, rejectPayout, verifyPayoutAccount } from "../controllers/payouts.controller.js";
import { allowRoles, requireCsrf, requireStaff } from "../middlewares/auth.js";
import { forgotPasswordLimiter, staffLoginLimiter } from "../middlewares/rateLimit.js";
import { validate, validateId } from "../middlewares/validate.js";
import { forgotPasswordSchema, resetPasswordSchema, payPayoutSchema, rejectPayoutSchema, reviewDocumentSchema, verifyPayoutSchema } from "../validators/access.validator.js";
import { loginSchema } from "../validators/auth.validator.js";
import { getRisk } from "../controllers/risk.controller.js";
import { deleteMessage, getMessages, updateMessage } from "../controllers/contact.controller.js";
import { updateMessageSchema } from "../validators/contact.validator.js";
import { getRevenue } from "../controllers/revenue.controller.js";
import { getSystemSettings, sendTestEmail, updateSystemSettings } from "../controllers/settings.controller.js";
import { testEmailSchema } from "../validators/settings.validator.js";
import {
  closeReconRun,
  createReconRun,
  deleteReconRun,
  getReconRun,
  getReconRuns,
  markReconItems,
  refreshReconRun,
  reopenReconRun,
  updateReconRun,
} from "../controllers/recon.controller.js";
import { closeReconSchema, markReconSchema, startReconSchema, updateReconSchema } from "../validators/recon.validator.js";
import { createFeeRule, deleteFeeRule, getFeeRule, getFeeRules, getQuote, getTiers, updateFeeRule } from "../controllers/pricing.controller.js";
import { createFeeRuleSchema, updateFeeRuleSchema } from "../validators/gateways.validator.js";
import { addBlock, createAdjustment, createRefund, decideApproval, getAlerts, getApprovals, getBlocklist, getGatewayHealth, getMerchantBalance, removeBlock, search } from "../controllers/console.controller.js";
import { adjustmentSchema, blockSchema, decideSchema, refundSchema } from "../validators/console.validator.js";
import gatewaysRoutes from "./gateways.routes.js";
import merchantsRoutes from "./merchants.routes.js";
import usersRoutes from "./users.routes.js";

// Everything the admin console calls: /admin/*
const router = Router();
const password = passwordHandlers("user");

// Who may do what
const compliance = allowRoles("super_admin", "compliance");
const finance = allowRoles("super_admin", "finance");
const support = allowRoles("super_admin", "compliance", "support");

// Open: signing in and out, and recovering a password.
router.post("/auth/login", staffLoginLimiter, validate(loginSchema), staffLogin);
router.post("/auth/logout", staffLogout);
router.post("/auth/forgot-password", validate(forgotPasswordSchema), forgotPasswordLimiter, password.forgotPassword);
router.get("/auth/token", password.checkToken);
router.post("/auth/reset-password", validate(resetPasswordSchema), password.resetPassword);

// Signed-in staff only from here down.
router.use(requireStaff, requireCsrf);

router.get("/me", getStaffMe);
router.get("/stats", getStats);
router.get("/stats/payments", getPaymentStats);
router.get("/audit", getAudit);
router.get("/search", search); // Ctrl+K
router.get("/alerts", getAlerts); // the bell
router.get("/gateways-health", getGatewayHealth);

router.get("/merchants/:id/balance", validateId("id"), finance, getMerchantBalance);
router.post("/merchants/:id/adjustments", validateId("id"), finance, validate(adjustmentSchema), createAdjustment);
router.use("/merchants", merchantsRoutes); // businesses and their users
router.use("/staff", usersRoutes); // staff accounts (super admin)

// Merchant users across every merchant
router.get("/users", getAllMerchantUsers);
router.post("/users/:id/disable", validateId("id"), compliance, disableMerchantUser);
router.post("/users/:id/enable", validateId("id"), compliance, enableMerchantUser);
router.post("/users/:id/sign-out", validateId("id"), support, signOutMerchantUser);
router.post("/users/:id/send-access", validateId("id"), support, sendAccessEmail);

// Verification documents (compliance) and payout accounts (finance)
router.get("/documents/:id/file", validateId("id"), compliance, viewDocumentFile);
router.post("/documents/:id/review", validateId("id"), compliance, validate(reviewDocumentSchema), reviewDocument);
router.post("/payout-accounts/:id/verify", validateId("id"), finance, validate(verifyPayoutSchema), verifyPayoutAccount);

// Gateways, pricing and plans
router.use("/gateways", gatewaysRoutes);
router.get("/pricing", getFeeRules);
router.get("/pricing/quote", getQuote);
router.get("/pricing/:id", validateId("id"), getFeeRule);
router.post("/pricing", finance, validate(createFeeRuleSchema), createFeeRule);
router.patch("/pricing/:id", validateId("id"), finance, validate(updateFeeRuleSchema), updateFeeRule);
router.delete("/pricing/:id", validateId("id"), finance, deleteFeeRule);
router.get("/tiers", getTiers);

// Payments across every business
router.get("/transactions", getAllTransactions);
router.get("/transactions/:id", getAnyTransaction);
router.post("/transactions/:id/cancel", finance, cancelTransaction);
router.get("/exports/transactions", finance, exportTransactionsAdmin);
router.post("/transactions/:id/refunds", finance, validate(refundSchema), createRefund);

// Refunds and balance changes above the limit wait for a second staff member (finance)
router.get("/approvals", finance, getApprovals);
router.post("/approvals/:kind/:id", finance, validate(decideSchema), decideApproval);

// Phone numbers, emails and IPs that can't pay or sign up
router.get("/blocklist", support, getBlocklist);
router.post("/blocklist", compliance, validate(blockSchema), addBlock);
router.delete("/blocklist/:id", validateId("id"), compliance, removeBlock);

// Risk: unusual payments and businesses close to their daily limits
router.get("/risk", getRisk);

// Revenue and manual reconciliation (finance)
const superAdmin = allowRoles("super_admin");
router.get("/revenue", finance, getRevenue);
router.get("/payouts", finance, getAllPayouts);
router.post("/payouts/:id/paid", validateId("id"), finance, validate(payPayoutSchema), markPayoutPaid);
router.post("/payouts/:id/reject", validateId("id"), finance, validate(rejectPayoutSchema), rejectPayout);
router.get("/reconciliation", finance, getReconRuns);
router.post("/reconciliation", finance, validate(startReconSchema), createReconRun);
router.get("/reconciliation/:id", validateId("id"), finance, getReconRun);
router.patch("/reconciliation/:id", validateId("id"), finance, validate(updateReconSchema), updateReconRun);
router.post("/reconciliation/:id/items", validateId("id"), finance, validate(markReconSchema), markReconItems);
router.post("/reconciliation/:id/refresh", validateId("id"), finance, refreshReconRun);
router.post("/reconciliation/:id/close", validateId("id"), finance, validate(closeReconSchema), closeReconRun);
router.post("/reconciliation/:id/reopen", validateId("id"), superAdmin, reopenReconRun);
router.delete("/reconciliation/:id", validateId("id"), superAdmin, deleteReconRun);

// Messages from the website's contact form
router.get("/messages", getMessages);
router.patch("/messages/:id", validateId("id"), validate(updateMessageSchema), updateMessage);
router.delete("/messages/:id", validateId("id"), allowRoles("super_admin"), deleteMessage);

// Emails the platform sent
router.get("/emails", allowRoles("super_admin", "support"), getEmails);
router.get("/emails/:id", validateId("id"), allowRoles("super_admin", "support"), getEmail);

// System settings (super admins only)
router.get("/settings", superAdmin, getSystemSettings);
router.patch("/settings/:section", superAdmin, updateSystemSettings);
router.post("/settings/email/test", superAdmin, validate(testEmailSchema), sendTestEmail);

export default router;
