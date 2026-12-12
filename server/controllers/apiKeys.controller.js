import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { toApiKey } from "../services/kyb.service.js";
import { audit } from "../utils/audit.js";
import { randomSecret, sha256 } from "../utils/crypto.js";

// The business's API keys: /panel/api-keys. Viewers can't see keys.
// A key looks like sk_test_… or sk_live_…; only its hash is stored, so it's shown once.

const notViewer = (req, res) => {
  if (req.member.role === "viewer") {
    res.status(403);
    throw new Error("Viewers can't see or manage API keys");
  }
};

// GET /panel/api-keys
export const getApiKeys = asyncHandler(async (req, res) => {
  notViewer(req, res);

  const keys = await prisma.apiKey.findMany({ where: { merchantId: req.merchant.id }, orderBy: { createdAt: "desc" } });

  res.status(200).json({ data: keys.map(toApiKey) });
});

// POST /panel/api-keys { name, mode } — live keys only for a verified, active business.
export const createApiKey = asyncHandler(async (req, res) => {
  notViewer(req, res);
  const { name, mode } = req.body;

  if (mode === "live" && !(req.merchant.kybStatus === "approved" && req.merchant.status === "active")) {
    res.status(403);
    throw new Error("Live keys unlock once your business is verified");
  }

  const secret = `sk_${mode}_${randomSecret(24)}`;

  const key = await prisma.apiKey.create({
    data: {
      merchantId: req.merchant.id,
      name,
      mode,
      prefix: secret.slice(0, 12), // "sk_test_ab12"
      keyHash: sha256(secret),
      createdBy: req.member.id,
    },
  });

  await audit(req, { action: "api_key.created", merchantId: req.merchant.id, target: key.id, details: { name, mode, prefix: key.prefix } });

  // The only time the secret leaves the server.
  res.status(201).json({ ...toApiKey(key), secret });
});

// POST /panel/api-keys/:id/revoke — the key stops working at once. Can't be undone.
export const revokeApiKey = asyncHandler(async (req, res) => {
  notViewer(req, res);

  const key = await prisma.apiKey.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });

  if (!key) {
    res.status(404);
    throw new Error("API key not found");
  }

  if (!key.revokedAt) {
    await prisma.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
    await audit(req, { action: "api_key.revoked", merchantId: req.merchant.id, target: key.id, details: { prefix: key.prefix } });
  }

  res.status(200).json({ message: "Key revoked" });
});
