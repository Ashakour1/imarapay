import crypto from "node:crypto";
import fs from "node:fs/promises";
import asyncHandler from "express-async-handler";
import { sendStatusChange } from "../services/notify.service.js";
import prisma from "../db/prisma.js";
import { sendInvite, sendKybResult } from "../services/access.service.js";
import { FILE_TYPES, deleteFile, detectFileType, filePath, fileProblem, requiredDocuments, saveFile, toApiKey, toDocument, toPayoutAccount } from "../services/kyb.service.js";
import { createMerchantWithOwner, toMember, toOwner } from "../services/merchant.service.js";
import { removePayoutAccount } from "../services/payout.service.js";
import { audit, toAuditRow } from "../utils/audit.js";
import { randomSecret, sha256 } from "../utils/crypto.js";

// All routes here are under /admin/merchants and need a signed-in staff user.

// The fields the admin pages show for a business.
const toMerchant = (m) => ({
  id: m.id,
  legalName: m.legalName,
  tradingName: m.tradingName,
  country: m.country,
  businessType: m.businessType,
  registrationNo: m.registrationNo,
  website: m.website,
  status: m.status,
  kybStatus: m.kybStatus,
  kybNote: m.kybNote,
  kybReviewedAt: m.kybReviewedAt,
  tierCode: m.tierCode,
  tierName: m.tier?.name ?? null,
  integrations: m.integrations,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});

// Finds the business in :id, or stops with 404.
const findMerchant = async (req, res) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: req.params.id } });

  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }

  return merchant;
};

// GET /admin/merchants?status=active&kybStatus=submitted&country=SO&q=hodan
export const getMerchants = asyncHandler(async (req, res) => {
  const { status, kybStatus, country, q } = req.query;

  const merchants = await prisma.merchant.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(kybStatus ? { kybStatus } : {}),
      ...(country ? { country } : {}),
      ...(q
        ? {
            OR: [
              { legalName: { contains: q, mode: "insensitive" } },
              { tradingName: { contains: q, mode: "insensitive" } },
              { registrationNo: { contains: q, mode: "insensitive" } },
              { users: { some: { role: "owner", email: { contains: q, mode: "insensitive" } } } },
              { owner: { email: { contains: q, mode: "insensitive" } } },
              { owner: { fullName: { contains: q, mode: "insensitive" } } },
              { owner: { idNumber: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      tier: { select: { name: true } },
      owner: true,
      users: { where: { role: "owner" }, select: { fullName: true, email: true } },
      _count: { select: { documents: true } },
    },
    // The review queue shows the longest-waiting first.
    orderBy: kybStatus === "submitted" ? { updatedAt: "asc" } : { createdAt: "desc" },
    take: 200,
  });

  const data = merchants.map(({ users, owner, _count, ...m }) => ({
    ...toMerchant(m),
    ownerName: owner?.fullName ?? users[0]?.fullName ?? null,
    ownerEmail: owner?.email ?? users[0]?.email ?? null,
    documents: _count.documents,
  }));

  res.status(200).json({ data });
});

// GET /admin/merchants/:id — the business with its users, documents, payout accounts and keys.
export const getMerchant = asyncHandler(async (req, res) => {
  const merchant = await prisma.merchant.findUnique({
    where: { id: req.params.id },
    include: {
      owner: true,
      users: { where: { status: { not: "deleted" } }, orderBy: { createdAt: "asc" } },
      documents: { include: { reviewer: { select: { fullName: true } } }, orderBy: { createdAt: "desc" } },
      payoutAccounts: { include: { verifier: { select: { fullName: true } } }, orderBy: { createdAt: "asc" } },
      apiKeys: { orderBy: { createdAt: "desc" } },
      tier: true,
    },
  });

  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }

  const { users, owner, documents, payoutAccounts, apiKeys, ...m } = merchant;

  res.status(200).json({
    merchant: toMerchant(m),
    owner: toOwner(owner),
    users: users.map(toMember),
    requiredDocuments: requiredDocuments(m.businessType),
    documents: documents.map(toDocument),
    payoutAccounts: payoutAccounts.map(toPayoutAccount),
    apiKeys: apiKeys.map(toApiKey),
  });
});

// GET /admin/merchants/:id/audit — this business's activity, newest first.
export const getMerchantAudit = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);

  const rows = await prisma.auditLog.findMany({
    where: { merchantId: merchant.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const name = merchant.tradingName || merchant.legalName;
  res.status(200).json({ data: rows.map((r) => toAuditRow(r, name)) });
});

// POST /admin/merchants — staff add a business with its owner.
// No temporary password = the owner gets an invite email.
export const createMerchant = asyncHandler(async (req, res) => {
  const { ownerName, ownerEmail, ownerPhone, ownerIdType, ownerIdNumber, temporaryPassword, ...business } = req.body;

  const merchant = await createMerchantWithOwner({
    ...business,
    owner: { fullName: ownerName, email: ownerEmail, phone: ownerPhone, idType: ownerIdType, idNumber: ownerIdNumber, password: temporaryPassword },
  });

  if (!merchant) {
    res.status(400);
    throw new Error("This email already has an account");
  }

  const owner = merchant.users[0];
  if (!temporaryPassword) await sendInvite({ ...owner, merchant });

  await audit(req, { action: "merchant.created", merchantId: merchant.id, details: { ownerEmail } });

  res.status(201).json({ id: merchant.id });
});

// PATCH /admin/merchants/:id — edit business details.
export const updateMerchant = asyncHandler(async (req, res) => {
  await findMerchant(req, res);

  if (req.body.tierCode) {
    const tier = await prisma.tier.findUnique({ where: { code: req.body.tierCode } });
    if (!tier || !tier.isActive) {
      res.status(400);
      throw new Error("Choose an available plan");
    }
  }

  const merchant = await prisma.merchant.update({
    where: { id: req.params.id },
    data: req.body,
    include: { tier: true },
  });

  await audit(req, { action: "merchant.updated", merchantId: merchant.id, details: { fields: Object.keys(req.body) } });

  res.status(200).json(toMerchant(merchant));
});

// POST /admin/merchants/:id/decision — approve or reject a submitted verification.
// Approving needs every required document approved first.
export const decideMerchant = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const { decision, note } = req.body;

  if (merchant.kybStatus !== "submitted") {
    res.status(400);
    throw new Error("Only a business that submitted its documents can be approved or rejected");
  }

  const approve = decision === "approve";

  if (approve) {
    const approved = await prisma.kybDocument.findMany({
      where: { merchantId: merchant.id, status: "approved" },
      select: { type: true },
    });
    const approvedTypes = new Set(approved.map((d) => d.type));
    const missing = requiredDocuments(merchant.businessType).filter((t) => !approvedTypes.has(t));

    if (missing.length) {
      res.status(400);
      throw new Error("Approve every required document first");
    }
  }

  const updated = await prisma.merchant.update({
    where: { id: merchant.id },
    data: {
      kybStatus: approve ? "approved" : "rejected",
      kybNote: note ?? null,
      kybReviewedAt: new Date(),
      // Approving makes a pending business active. A suspended one stays suspended.
      ...(approve && merchant.status === "pending" ? { status: "active" } : {}),
    },
  });

  await audit(req, { action: approve ? "merchant.approved" : "merchant.rejected", merchantId: merchant.id, details: note ? { note } : {} });
  await sendKybResult(updated, approve, note);

  res.status(200).json(toMerchant(updated));
});

// POST /admin/merchants/:id/status — suspend, or bring back a suspended business.
// Suspending revokes the business's live API keys straight away.
export const setMerchantStatus = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const { status, reason } = req.body;

  if (merchant.status === "closed") {
    res.status(400);
    throw new Error("This business is closed and can't be changed");
  }

  if (status === "suspended" && merchant.status === "suspended") {
    res.status(400);
    throw new Error("This business is already suspended");
  }

  if (status === "active" && merchant.status !== "suspended") {
    res.status(400);
    throw new Error("Only a suspended business can be reactivated");
  }

  const suspending = status === "suspended";

  const [updated] = await prisma.$transaction([
    prisma.merchant.update({
      where: { id: merchant.id },
      // Reactivating goes back to "active" only if the business is verified; otherwise "pending".
      data: { status: suspending ? "suspended" : merchant.kybStatus === "approved" ? "active" : "pending" },
    }),
    ...(suspending
      ? [prisma.apiKey.updateMany({ where: { merchantId: merchant.id, mode: "live", revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ]);

  await audit(req, { action: suspending ? "merchant.suspended" : "merchant.reactivated", merchantId: merchant.id, details: { reason } });
  await sendStatusChange(merchant, suspending, reason);

  res.status(200).json(toMerchant(updated));
});

// DELETE /admin/merchants/:id — super admin only; the legal name must be typed to confirm.
// A business that never took a payment is deleted for good with its users, keys, documents
// and payout accounts. One with payments is closed instead: locked out for good, but its
// money records stay.
export const deleteMerchant = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);

  if (req.body.confirm.toLowerCase() !== merchant.legalName.trim().toLowerCase()) {
    res.status(400);
    throw new Error("The name you typed doesn't match the legal business name");
  }

  if (await prisma.transaction.count({ where: { merchantId: merchant.id } })) {
    await prisma.$transaction([
      prisma.merchant.update({ where: { id: merchant.id }, data: { status: "closed" } }),
      prisma.merchantUser.updateMany({ where: { merchantId: merchant.id }, data: { sessionVersion: { increment: 1 } } }),
      prisma.apiKey.updateMany({ where: { merchantId: merchant.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await audit(req, { action: "merchant.closed", merchantId: merchant.id, details: { merchantName: merchant.legalName } });
    return res.status(200).json({ result: "closed" });
  }

  const files = await prisma.kybDocument.findMany({ where: { merchantId: merchant.id }, select: { fileKey: true } });
  const owner = await prisma.merchantOwner.findUnique({ where: { merchantId: merchant.id }, select: { idFileKey: true } });
  await prisma.merchant.delete({ where: { id: merchant.id } });
  await Promise.all([...files.map((f) => deleteFile(f.fileKey)), owner?.idFileKey ? deleteFile(owner.idFileKey) : null]);

  await audit(req, { action: "merchant.deleted", merchantId: merchant.id, details: { merchantName: merchant.legalName } });

  res.status(200).json({ result: "deleted" });
});

// POST /admin/merchants/:id/api-keys { name, mode } — compliance makes a key for the business.
// The secret is shown once; give it to the business safely.
export const createMerchantKey = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const { name, mode } = req.body;

  if (merchant.status === "closed") {
    res.status(400);
    throw new Error("This business is closed");
  }
  if (mode === "live" && !(merchant.kybStatus === "approved" && merchant.status === "active")) {
    res.status(403);
    throw new Error("Live keys need a verified, active business");
  }

  const secret = `sk_${mode}_${randomSecret(24)}`;
  const key = await prisma.apiKey.create({
    data: { merchantId: merchant.id, name, mode, prefix: secret.slice(0, 12), keyHash: sha256(secret) },
  });

  await audit(req, { action: "api_key.created", merchantId: merchant.id, target: key.id, details: { name, mode, prefix: key.prefix, byStaff: true } });
  res.status(201).json({ ...toApiKey(key), secret });
});

// POST /admin/merchants/:id/api-keys/:keyId/revoke — compliance stops a key.
export const revokeMerchantKey = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const key = await prisma.apiKey.findFirst({ where: { id: req.params.keyId, merchantId: merchant.id } });

  if (!key) {
    res.status(404);
    throw new Error("API key not found");
  }

  if (!key.revokedAt) {
    await prisma.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
    await audit(req, { action: "api_key.revoked", merchantId: merchant.id, target: key.id, details: { prefix: key.prefix } });
  }

  res.status(200).json({ message: "Key revoked" });
});

// DELETE /admin/merchants/:id/payout-accounts/:accountId
export const deleteMerchantPayoutAccount = asyncHandler(async (req, res) => {
  const merchant = await findMerchant(req, res);
  const account = await prisma.payoutAccount.findFirst({ where: { id: req.params.accountId, merchantId: merchant.id } });

  if (!account) {
    res.status(404);
    throw new Error("Payout account not found");
  }

  await removePayoutAccount(account);
  await audit(req, { action: "payout_account.deleted", merchantId: merchant.id, target: account.id, details: { last4: account.accountLast4 } });

  res.status(200).json({ message: "Payout account deleted" });
});

// Saves the owner's ID image and drops the previous file, if there was one.
const saveOwnerIdImage = async (res, merchantId, file) => {
  const problem = fileProblem(file);
  if (problem) {
    res.status(400);
    throw new Error(problem);
  }

  const owner = await prisma.merchantOwner.findUnique({ where: { merchantId } });
  if (!owner) {
    res.status(404);
    throw new Error("Owner details not found");
  }

  const mimeType = detectFileType(file.buffer);
  const fileKey = `${merchantId}/owner-${crypto.randomUUID()}.${FILE_TYPES[mimeType].ext}`;
  await saveFile(fileKey, file.buffer);

  const updated = await prisma.merchantOwner.update({
    where: { id: owner.id },
    data: {
      idFileKey: fileKey,
      idFileName: file.originalname.slice(0, 200),
    },
  });
  if (owner.idFileKey) await deleteFile(owner.idFileKey);
  return updated;
};

// POST /admin/merchants/:id/owner/id-image (multipart: file)
export const uploadOwnerIdImage = asyncHandler(async (req, res) => {
  const updated = await saveOwnerIdImage(res, req.params.id, req.file);
  await audit(req, { action: "owner_id.uploaded", merchantId: updated.merchantId, target: updated.id, details: { idType: updated.idType } });
  res.status(200).json(toOwner(updated));
});

// POST /panel/owner/id-image — the business adds the owner's ID image after signing up.
export const uploadOwnOwnerIdImage = asyncHandler(async (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") {
    res.status(403);
    throw new Error("Only the owner or an admin can update owner details");
  }

  const updated = await saveOwnerIdImage(res, req.merchant.id, req.file);
  await audit(req, { action: "owner_id.uploaded", merchantId: updated.merchantId, target: updated.id, details: { idType: updated.idType } });
  res.status(200).json(toOwner(updated));
});

// GET /admin/merchants/:id/owner/id-image — the file itself. Every view is written to the audit log.
export const viewOwnerIdImage = asyncHandler(async (req, res) => {
  const owner = await prisma.merchantOwner.findUnique({ where: { merchantId: req.params.id } });

  if (!owner?.idFileKey) {
    res.status(404);
    throw new Error("No ID image has been added");
  }

  let file;
  try {
    file = await fs.readFile(filePath(owner.idFileKey));
  } catch {
    res.status(404);
    throw new Error("The file is missing from storage");
  }

  await audit(req, { action: "owner_id.viewed", merchantId: owner.merchantId, target: owner.id, details: { idType: owner.idType } });

  res.setHeader("Content-Type", detectFileType(file) ?? "application/octet-stream");
  res.setHeader("Content-Disposition", `inline; filename="${(owner.idFileName ?? "id").replace(/[^\w.\- ]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(file);
});
