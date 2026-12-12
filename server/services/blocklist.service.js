import prisma from "../db/prisma.js";
import { sha256 } from "../utils/crypto.js";
import { maskPhone, normalizePhone } from "../utils/phone.js";

// Phone numbers, emails and IP addresses staff blocked. Only a hash is stored,
// plus a label staff can recognise (a masked phone, the email, the IP).

const clean = {
  phone: (v) => normalizePhone(v),
  email: (v) => (typeof v === "string" && /^\S+@\S+\.\S+$/.test(v.trim()) ? v.trim().toLowerCase() : null),
  ip: (v) => (typeof v === "string" && /^[0-9a-f.:]{3,45}$/i.test(v.trim()) ? v.trim().replace(/^::ffff:/, "") : null),
};

const hashOf = (kind, value) => sha256(`${kind}:${value}`);

// The cleaned value and its label, or null when it doesn't look like a phone, email or IP.
export const prepare = (kind, raw) => {
  const value = clean[kind]?.(raw);
  return value ? { valueHash: hashOf(kind, value), label: kind === "phone" ? maskPhone(value) : value } : null;
};

// The first of these that is blocked ("phone", "email" or "ip"), or null.
export const blockedBy = async ({ phone, email, ip } = {}) => {
  const checks = Object.entries({ phone, email, ip })
    .map(([kind, raw]) => [kind, raw && clean[kind](raw)])
    .filter(([, value]) => value);
  if (!checks.length) return null;
  const hit = await prisma.blockedValue.findFirst({ where: { OR: checks.map(([kind, value]) => ({ kind, valueHash: hashOf(kind, value) })) } });
  return hit?.kind ?? null;
};

export const BLOCKED_MESSAGE = "This payment can't be made. Contact the business if you think this is a mistake.";
