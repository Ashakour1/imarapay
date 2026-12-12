import bcrypt from "bcryptjs";
import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { audit } from "../utils/audit.js";

// Staff accounts: /admin/staff — super admins only.

// Fields that are safe to send back. Never send passwordHash.
const publicFields = { id: true, fullName: true, email: true, role: true, status: true, lastLoginAt: true, createdAt: true };

// Finds a staff user by :id (not deleted), or stops with 404.
const findUser = async (req, res) => {
  const user = await prisma.user.findFirst({ where: { id: req.params.id, status: { not: "deleted" } } });

  if (!user) {
    res.status(404);
    throw new Error("Staff member not found");
  }

  return user;
};

// Stops if the change would leave nobody able to manage staff.
const keepOneSuperAdmin = async (user, res) => {
  if (user.role !== "super_admin" || user.status !== "active") return;

  const activeSuperAdmins = await prisma.user.count({ where: { role: "super_admin", status: "active" } });

  if (activeSuperAdmins <= 1) {
    res.status(400);
    throw new Error("There must always be at least one active super admin");
  }
};

// Stops if a staff member tries this on their own account.
const notYourself = (req, res, user, message) => {
  if (user.id === req.user.id) {
    res.status(400);
    throw new Error(message);
  }
};

// GET /admin/staff
export const getUsers = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { status: { not: "deleted" } },
    select: publicFields,
    orderBy: { createdAt: "asc" },
  });

  res.status(200).json({ data: users });
});

// POST /admin/staff — req.body was already checked by createUserSchema.
export const createUser = asyncHandler(async (req, res) => {
  const { fullName, email, role, temporaryPassword } = req.body;

  const userExists = await prisma.user.findUnique({ where: { email } });

  if (userExists) {
    res.status(400);
    throw new Error("A staff account with this email already exists");
  }

  const user = await prisma.user.create({
    data: { fullName, email, role, passwordHash: await bcrypt.hash(temporaryPassword, 12) },
    select: publicFields,
  });

  await audit(req, { action: "staff.created", target: user.id, details: { email, role } });
  res.status(201).json(user);
});

// GET /admin/staff/:id
export const getUser = asyncHandler(async (req, res) => {
  const user = await findUser(req, res);
  const { passwordHash, ...safe } = user;
  res.status(200).json(safe);
});

// PATCH /admin/staff/:id — name and role. Nobody can change their own role.
export const updateUser = asyncHandler(async (req, res) => {
  const user = await findUser(req, res);
  const { fullName, role } = req.body;

  if (role && role !== user.role) {
    notYourself(req, res, user, "You can't change your own role");
    if (role !== "super_admin") await keepOneSuperAdmin(user, res);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { ...(fullName ? { fullName } : {}), ...(role ? { role } : {}) },
    select: publicFields,
  });

  await audit(req, { action: "staff.updated", target: user.id, details: { email: user.email, ...req.body } });
  res.status(200).json(updated);
});

// POST /admin/staff/:id/disable — blocked and signed out everywhere; can be enabled again.
export const disableUser = asyncHandler(async (req, res) => {
  const user = await findUser(req, res);
  notYourself(req, res, user, "You can't disable your own account");
  await keepOneSuperAdmin(user, res);

  await prisma.user.update({
    where: { id: user.id },
    data: { status: "suspended", sessionVersion: { increment: 1 } },
  });

  await audit(req, { action: "staff.disabled", target: user.id, details: { email: user.email } });
  res.status(200).json({ message: "Staff member disabled" });
});

// POST /admin/staff/:id/enable
export const enableUser = asyncHandler(async (req, res) => {
  const user = await findUser(req, res);

  await prisma.user.update({ where: { id: user.id }, data: { status: "active" } });

  await audit(req, { action: "staff.enabled", target: user.id, details: { email: user.email } });
  res.status(200).json({ message: "Staff member enabled" });
});

// DELETE /admin/staff/:id — soft delete: the row stays so the audit history still shows who did what.
export const deleteUser = asyncHandler(async (req, res) => {
  const user = await findUser(req, res);
  notYourself(req, res, user, "You can't delete your own account");
  await keepOneSuperAdmin(user, res);

  await prisma.user.update({
    where: { id: user.id },
    // Soft delete: keep the row, block sign-in, and sign out every device.
    data: { status: "deleted", sessionVersion: { increment: 1 } },
  });

  await audit(req, { action: "staff.deleted", target: user.id, details: { email: user.email } });
  res.status(200).json({ message: "User deleted" });
});
