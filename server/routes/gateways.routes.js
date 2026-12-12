import { Router } from "express";
import {
  createCommission,
  createGateway,
  deleteCommission,
  deleteGateway,
  getConnectors,
  getGateway,
  getGateways,
  saveAccount,
  updateGateway,
  updateGatewayDetails,
} from "../controllers/gateways.controller.js";
import { allowRoles } from "../middlewares/auth.js";
import { validate, validateId } from "../middlewares/validate.js";
import {
  createCommissionSchema,
  createGatewaySchema,
  saveAccountSchema,
  updateGatewayDetailsSchema,
  updateGatewaySchema,
} from "../validators/gateways.validator.js";

// /admin/gateways — every staff role can look.
// Super admins add, change and delete gateways and credentials; finance sets operator rates.
const router = Router();
const superAdmin = allowRoles("super_admin");
const finance = allowRoles("super_admin", "finance");

router.get("/", getGateways);
router.get("/connectors", getConnectors);
router.post("/", superAdmin, validate(createGatewaySchema), createGateway);

router.get("/:code", getGateway);
router.patch("/:code", superAdmin, validate(updateGatewaySchema), updateGateway);
router.patch("/:code/details", superAdmin, validate(updateGatewayDetailsSchema), updateGatewayDetails);
router.delete("/:code", superAdmin, deleteGateway);

router.post("/:code/commissions", finance, validate(createCommissionSchema), createCommission);
router.delete("/:code/commissions/:id", validateId("id"), finance, deleteCommission);

router.put("/:code/accounts/:mode", superAdmin, validate(saveAccountSchema), saveAccount);

export default router;
