import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { sha256 } from "../utils/crypto.js";

// Idempotency-Key: a business sends the same key when it retries a request (say its network
// dropped). We answer the retry with the first answer instead of doing the work twice.
//
//   same key + same body      -> the saved answer
//   same key + different body -> 409, so a bug can't reuse a key by accident
//   same key, first still running -> 409, try again shortly
//
// Keys are kept for 24 hours. Use after requireApiKey.
const LOCK_MS = 3 * 60 * 1000; // longer than a payment can wait for the customer's PIN

export const idempotent = asyncHandler(async (req, res, next) => {
  const key = req.get("idempotency-key");
  if (!key) return next();

  if (key.length > 200) {
    res.status(400);
    throw new Error("Idempotency-Key can be at most 200 characters");
  }

  const methodPath = `${req.method} ${req.baseUrl}${req.path}`;
  const requestHash = sha256(`${methodPath}\n${JSON.stringify(req.body ?? {})}`);
  const where = { merchantId_mode_key: { merchantId: req.merchant.id, mode: req.mode, key } };

  const data = { methodPath, requestHash, responseStatus: null, responseBody: null, lockedUntil: new Date(Date.now() + LOCK_MS), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) };

  // Claim the key with one insert: if two requests arrive at once, only one insert can win.
  let claimed = true;
  try {
    await prisma.idempotencyKey.create({ data: { merchantId: req.merchant.id, mode: req.mode, key, ...data } });
  } catch (err) {
    if (err.code !== "P2002") throw err;
    claimed = false;
  }

  const saved = claimed ? null : await prisma.idempotencyKey.findUnique({ where });

  if (saved && saved.expiresAt > new Date()) {
    if (saved.requestHash !== requestHash) {
      res.status(409);
      throw Object.assign(new Error("This Idempotency-Key was already used for a different request."), { publicCode: "idempotency_key_reused" });
    }
    if (saved.responseStatus !== null) {
      res.set("Idempotent-Replayed", "true");
      return res.status(saved.responseStatus).json(saved.responseBody);
    }
    if (saved.lockedUntil && saved.lockedUntil > new Date()) {
      res.status(409);
      throw Object.assign(new Error("The first request with this Idempotency-Key is still running. Try again in a moment."), { publicCode: "idempotency_in_progress" });
    }
  }

  // An old expired key, or one whose first request crashed: take it over.
  if (!claimed) {
    const takenOver = await prisma.idempotencyKey.updateMany({
      where: { merchantId: req.merchant.id, mode: req.mode, key, OR: [{ expiresAt: { lte: new Date() } }, { responseStatus: null, lockedUntil: { lte: new Date() } }] },
      data,
    });
    if (!takenOver.count) {
      res.status(409);
      throw Object.assign(new Error("The first request with this Idempotency-Key is still running. Try again in a moment."), { publicCode: "idempotency_in_progress" });
    }
  }

  // Save the answer when it's sent. Server errors (5xx) aren't saved, so a retry can try again.
  const send = res.json.bind(res);
  res.json = (body) => {
    const status = res.statusCode;
    const finish = status >= 500 ? prisma.idempotencyKey.delete({ where }) : prisma.idempotencyKey.update({ where, data: { responseStatus: status, responseBody: JSON.parse(JSON.stringify(body)), lockedUntil: null } });
    finish.catch(() => {});
    return send(body);
  };

  next();
});
