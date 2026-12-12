import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { CSRF_COOKIE, readSession } from "../utils/session.js";
import { getSettings } from "../services/settings.service.js";

// Admin routes: the request must come from a signed-in, active staff user.
// Sets req.user.
export const requireStaff = asyncHandler(async (req, res, next) => {
  const session = readSession(req, "staff");
  const user = session ? await prisma.user.findUnique({ where: { id: session.sub } }) : null;

  // Signed out if: no cookie, user gone or not active, or signed out everywhere since.
  if (!user || user.status !== "active" || user.sessionVersion !== session.sv) {
    res.status(401);
    throw new Error("Please sign in again");
  }

  req.user = user;
  next();
});

// Merchant routes: a signed-in, active person whose business isn't closed.
// Sets req.member and req.merchant.
export const requireMerchant = asyncHandler(async (req, res, next) => {
  const session = readSession(req, "merchant");
  const member = session
    ? await prisma.merchantUser.findUnique({ where: { id: session.sub }, include: { merchant: { include: { tier: true } } } })
    : null;

  if (!member || member.status !== "active" || member.sessionVersion !== session.sv || member.merchant.status === "closed") {
    res.status(401);
    throw new Error("Please sign in again");
  }

  const { merchant, ...person } = member;
  req.member = person;
  req.merchant = merchant;
  next();
});

// Only these staff roles may continue. Use after requireStaff.
export const allowRoles =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      res.status(403);
      throw new Error("Your role can't do this");
    }
    next();
  };

// Any change (POST, PATCH, DELETE…) must send the CSRF cookie's value back in a header.
export const requireCsrf = (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();

  const cookie = req.cookies?.[CSRF_COOKIE];
  if (!cookie || req.get("x-csrf-token") !== cookie) {
    res.status(403);
    throw new Error("Your session expired. Refresh the page and try again.");
  }
  next();
};

// Maintenance mode (Admin › Settings › Notices): business dashboards can look but not change anything.
// Payments, the hosted checkout and the API keep working.
export const pauseChangesInMaintenance = asyncHandler(async (req, res, next) => {
  if (req.method === "GET" || !(await getSettings()).notices.maintenance) return next();
  res.status(503);
  throw Object.assign(new Error("ImaraPay is doing maintenance. You can look around, but changes are paused for a short while."), { publicCode: "maintenance" });
});
