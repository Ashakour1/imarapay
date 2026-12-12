import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { audit } from "../utils/audit.js";

// The business's own details: /panel/merchant.
// req.member is the signed-in person, req.merchant their business (set by requireMerchant).
// Merchant users are managed by ImaraPay staff in the admin console, not here.

// PATCH /panel/merchant — the owner or an admin edits business details.
// Locked while documents are in review.
export const updateOwnBusiness = asyncHandler(async (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") {
    res.status(403);
    throw new Error("Only the owner or an admin can change business details");
  }

  if (req.merchant.kybStatus === "submitted") {
    res.status(400);
    throw new Error("Details are locked while your documents are in review");
  }

  await prisma.merchant.update({ where: { id: req.merchant.id }, data: req.body });

  await audit(req, { action: "merchant.updated", merchantId: req.merchant.id, details: { fields: Object.keys(req.body) } });
  res.status(200).json({ message: "Business details saved" });
});
