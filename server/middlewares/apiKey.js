import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { sha256 } from "../utils/crypto.js";

// The public API (/v1/*) is called by a business's own server with its secret key:
//   Authorization: Bearer sk_test_…   (or sk_live_…)
// Sets req.apiKey, req.merchant and req.mode ("test" or "live", from the key).
export const requireApiKey = asyncHandler(async (req, res, next) => {
  const header = req.get("authorization") ?? "";
  const secret = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  const fail = (status, code, message) => {
    res.status(status);
    const err = new Error(message);
    err.publicCode = code;
    throw err;
  };

  if (!/^sk_(test|live)_[\w-]{20,}$/.test(secret)) {
    fail(401, "missing_api_key", "Send your secret key as: Authorization: Bearer sk_test_…");
  }

  const key = await prisma.apiKey.findUnique({ where: { keyHash: sha256(secret) }, include: { merchant: true } });

  if (!key || key.revokedAt) fail(401, "invalid_api_key", "This API key is wrong or has been revoked.");
  if (key.merchant.status === "closed") fail(403, "account_closed", "This business account is closed.");
  if (key.mode === "live" && key.merchant.status !== "active") fail(403, "account_inactive", "This business isn't active for live payments.");

  // Not awaited: a slow "last used" write shouldn't slow the request down.
  prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  const { merchant, ...apiKey } = key;
  req.apiKey = apiKey;
  req.merchant = merchant;
  req.mode = key.mode;
  next();
});
