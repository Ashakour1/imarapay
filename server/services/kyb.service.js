import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Verification documents: which ones each kind of business needs, and where files live.

// Uploaded files are kept in server/uploads/kyb/<merchantId>/ — never served publicly.
export const UPLOAD_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "uploads", "kyb");

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

// Allowed file types, checked against the file's first bytes (not just its name).
export const FILE_TYPES = {
  "application/pdf": { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
};

export const detectFileType = (buffer) =>
  Object.entries(FILE_TYPES).find(([, t]) => t.magic.every((byte, i) => buffer[i] === byte))?.[0] ?? null;

// Every document type the panel can attach. A tax certificate is optional for everyone.
export const DOCUMENT_TYPES = ["registration_cert", "director_id", "proof_of_address", "tax_cert"];

// The documents a business must have approved before it can be verified.
// A tax certificate is optional for everyone.
export const requiredDocuments = (businessType) =>
  businessType === "sole_trader" ? ["director_id", "proof_of_address"] : ["registration_cert", "director_id", "proof_of_address"];

/** Why this file can't be saved, or null when it is a PDF, JPG or PNG under 10 MB. */
export const fileProblem = (file) => {
  if (!file || file.size === 0) return "Choose a file to upload";
  if (file.size > MAX_FILE_BYTES) return "Files can be up to 10 MB";
  if (!detectFileType(file.buffer)) return "Upload a PDF, JPG or PNG";
  return null;
};

/** Why this upload can't be saved, or null when the file is a PDF, JPG or PNG under 10 MB. */
export const uploadProblem = (type, file) => {
  if (!DOCUMENT_TYPES.includes(type)) return "Choose which document this is";
  return fileProblem(file);
};

export const filePath = (fileKey) => path.join(UPLOAD_ROOT, fileKey);

export const saveFile = async (fileKey, buffer) => {
  await fs.mkdir(path.dirname(filePath(fileKey)), { recursive: true });
  await fs.writeFile(filePath(fileKey), buffer);
};

export const deleteFile = (fileKey) => fs.rm(filePath(fileKey), { force: true });

// What the panel shows for a document.
export const toDocument = (d) => ({
  id: d.id,
  type: d.type,
  fileName: d.fileName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  sha256: d.sha256,
  status: d.status,
  reviewNote: d.reviewNote,
  reviewedAt: d.reviewedAt,
  reviewedByName: d.reviewer?.fullName ?? null,
  createdAt: d.createdAt,
});

// What the panel shows for a payout account. The full account number is never sent back.
export const toPayoutAccount = (p) => ({
  id: p.id,
  type: p.type,
  currency: p.currency,
  accountName: p.accountName,
  bankName: p.bankName,
  accountLast4: p.accountLast4,
  walletProvider: p.walletProvider,
  isDefault: p.isDefault,
  verifiedAt: p.verifiedAt,
  verifiedByName: p.verifier?.fullName ?? null,
  createdAt: p.createdAt,
});

// What the panel shows for an API key. The secret itself is only shown once, at creation.
export const toApiKey = (k) => ({
  id: k.id,
  name: k.name,
  mode: k.mode,
  prefix: k.prefix,
  lastUsedAt: k.lastUsedAt,
  revokedAt: k.revokedAt,
  createdAt: k.createdAt,
});
