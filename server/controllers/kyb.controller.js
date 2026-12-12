import crypto from "node:crypto";
import fs from "node:fs/promises";
import asyncHandler from "express-async-handler";
import { alertStaff } from "../services/notify.service.js";
import prisma from "../db/prisma.js";
import {
  FILE_TYPES,
  deleteFile,
  detectFileType,
  filePath,
  requiredDocuments,
  saveFile,
  toDocument,
  uploadProblem,
} from "../services/kyb.service.js";
import { audit } from "../utils/audit.js";
import { sha256 } from "../utils/crypto.js";

// ─────────── The business uploads its documents: /panel/kyb ───────────

const managersOnly = (req, res) => {
  if (req.member.role !== "owner" && req.member.role !== "admin") {
    res.status(403);
    throw new Error("Only the owner or an admin can manage verification documents");
  }
};

// Documents can't change while they're being reviewed or once the business is verified.
const notLocked = (req, res) => {
  if (req.merchant.kybStatus === "submitted" || req.merchant.kybStatus === "approved") {
    res.status(400);
    throw new Error(req.merchant.kybStatus === "submitted" ? "Your documents are in review" : "Your business is already verified");
  }
};

// GET /panel/kyb — status, which documents are needed, and what's been uploaded.
export const getKyb = asyncHandler(async (req, res) => {
  const documents = await prisma.kybDocument.findMany({ where: { merchantId: req.merchant.id }, orderBy: { createdAt: "desc" } });

  res.status(200).json({
    kybStatus: req.merchant.kybStatus,
    required: requiredDocuments(req.merchant.businessType),
    documents: documents.map(toDocument),
  });
});

// Writes one verified upload for a business. Callers check who is allowed first.
const writeDocument = async (merchantId, type, file) => {
  const mimeType = detectFileType(file.buffer);
  const fileKey = `${merchantId}/${crypto.randomUUID()}.${FILE_TYPES[mimeType].ext}`;
  await saveFile(fileKey, file.buffer);

  return prisma.kybDocument.create({
    data: {
      merchantId,
      type,
      fileKey,
      fileName: file.originalname.slice(0, 200),
      mimeType,
      sizeBytes: file.size,
      sha256: sha256(file.buffer),
    },
  });
};

// Stops with 400 when the type or the file itself is not acceptable.
const rejectBadUpload = (res, type, file) => {
  const problem = uploadProblem(type, file);
  if (!problem) return;
  res.status(400);
  throw new Error(problem);
};

// POST /panel/kyb/documents (multipart: type, file) — PDF, JPG or PNG up to 10 MB.
export const uploadDocument = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  notLocked(req, res);

  const { type } = req.body;
  const file = req.file;
  rejectBadUpload(res, type, file);

  const doc = await writeDocument(req.merchant.id, type, file);
  res.status(201).json(toDocument(doc));
});

// POST /admin/merchants/:id/documents (multipart: type, file)
// Staff attach a verification file while adding a business, or later from its page.
export const uploadMerchantDocument = asyncHandler(async (req, res) => {
  const merchant = await prisma.merchant.findUnique({ where: { id: req.params.id } });

  if (!merchant) {
    res.status(404);
    throw new Error("Merchant not found");
  }

  if (merchant.kybStatus === "approved") {
    res.status(400);
    throw new Error("This business is already verified");
  }

  const { type } = req.body;
  const file = req.file;
  rejectBadUpload(res, type, file);

  const doc = await writeDocument(merchant.id, type, file);
  await audit(req, { action: "kyb_document.uploaded", merchantId: merchant.id, target: doc.id, details: { type } });

  res.status(201).json(toDocument(doc));
});

// DELETE /panel/kyb/documents/:id — remove an upload that isn't approved.
export const deleteDocument = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  notLocked(req, res);

  const doc = await prisma.kybDocument.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });

  if (!doc) {
    res.status(404);
    throw new Error("Document not found");
  }

  if (doc.status === "approved") {
    res.status(400);
    throw new Error("Approved documents can't be removed");
  }

  await prisma.kybDocument.delete({ where: { id: doc.id } });
  await deleteFile(doc.fileKey);

  res.status(200).json({ message: "Document removed" });
});

// POST /panel/kyb/submit — send for review once every required document is uploaded.
export const submitKyb = asyncHandler(async (req, res) => {
  managersOnly(req, res);
  notLocked(req, res);

  if (!req.member.emailVerifiedAt) {
    res.status(403);
    throw new Error("Confirm your email first: open the link we sent you, or send a new one from your profile.");
  }

  const docs = await prisma.kybDocument.findMany({ where: { merchantId: req.merchant.id, status: { not: "rejected" } }, select: { type: true } });
  const have = new Set(docs.map((d) => d.type));
  const missing = requiredDocuments(req.merchant.businessType).filter((t) => !have.has(t));

  if (missing.length) {
    res.status(400);
    throw new Error("Upload every required document first");
  }

  await prisma.merchant.update({ where: { id: req.merchant.id }, data: { kybStatus: "submitted", kybNote: null } });
  await audit(req, { action: "kyb.submitted", merchantId: req.merchant.id });
  const name = req.merchant.tradingName || req.merchant.legalName;
  await alertStaff(["compliance"], { heading: `${name} is ready for review`, body: `${name} submitted its verification documents. Check them in the review queue.`, path: `/admin/merchants/${req.merchant.id}`, merchantId: req.merchant.id });

  res.status(200).json({ message: "Submitted for review" });
});

// ─────────── Staff review documents: /admin/documents ───────────

const findDocument = async (req, res) => {
  const doc = await prisma.kybDocument.findUnique({ where: { id: req.params.id } });

  if (!doc) {
    res.status(404);
    throw new Error("Document not found");
  }

  return doc;
};

// GET /admin/documents/:id/file — the file itself. Every view is written to the audit log.
export const viewDocumentFile = asyncHandler(async (req, res) => {
  const doc = await findDocument(req, res);

  let file;
  try {
    file = await fs.readFile(filePath(doc.fileKey));
  } catch {
    res.status(404);
    throw new Error("The file is missing from storage");
  }

  await audit(req, { action: "kyb_document.viewed", merchantId: doc.merchantId, target: doc.id, details: { type: doc.type } });

  res.setHeader("Content-Type", doc.mimeType);
  res.setHeader("Content-Disposition", `inline; filename="${doc.fileName.replace(/[^\w.\- ]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(file);
});

// POST /admin/documents/:id/review { status: "approved" | "rejected", note }
export const reviewDocument = asyncHandler(async (req, res) => {
  const doc = await findDocument(req, res);
  const { status, note } = req.body;

  const updated = await prisma.kybDocument.update({
    where: { id: doc.id },
    data: { status, reviewNote: status === "rejected" ? note : null, reviewedBy: req.user.id, reviewedAt: new Date() },
    include: { reviewer: { select: { fullName: true } } },
  });

  await audit(req, {
    action: status === "approved" ? "kyb_document.approved" : "kyb_document.rejected",
    merchantId: doc.merchantId,
    target: doc.id,
    details: { type: doc.type, ...(note ? { note } : {}) },
  });

  res.status(200).json(toDocument(updated));
});
