import { Router } from "express";
import { createUser, deleteUser, disableUser, enableUser, getUser, getUsers, updateUser } from "../controllers/users.controller.js";
import { allowRoles } from "../middlewares/auth.js";
import { validate, validateId } from "../middlewares/validate.js";
import { createUserSchema, updateUserSchema } from "../validators/user.validator.js";

// /admin/staff — only super admins manage staff accounts.
const router = Router();

router.use(allowRoles("super_admin"));

router.get("/", getUsers);
router.post("/", validate(createUserSchema), createUser);
router.get("/:id", validateId("id"), getUser);
router.patch("/:id", validateId("id"), validate(updateUserSchema), updateUser);
router.post("/:id/disable", validateId("id"), disableUser);
router.post("/:id/enable", validateId("id"), enableUser);
router.delete("/:id", validateId("id"), deleteUser);

export default router;
