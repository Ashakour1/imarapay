import crypto from "node:crypto";
import jwt from "jsonwebtoken";

// Two kinds of sign-in, each with its own cookie:
//   staff    -> "imp_staff"   sent only to /admin/*  (8 hours)
//   merchant -> "imp_session" sent only to /panel/*  (7 days)
// Plus "imp_csrf": a random value page scripts can read and send back in the
// X-CSRF-Token header, so other websites can't make changes in your name.
export const SESSIONS = {
  staff: { cookie: "imp_staff", path: "/admin", maxAgeMs: 8 * 60 * 60 * 1000 },
  merchant: { cookie: "imp_session", path: "/panel", maxAgeMs: 7 * 24 * 60 * 60 * 1000 },
};
export const CSRF_COOKIE = "imp_csrf";

const secure = process.env.NODE_ENV === "production";

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing from .env");
  return process.env.JWT_SECRET;
};

// Signs the person in: sets the session cookie and a fresh CSRF cookie.
// `sv` (sessionVersion) lets us sign someone out everywhere by adding 1 to it.
export const startSession = (res, kind, person) => {
  const { cookie, path, maxAgeMs } = SESSIONS[kind];
  const token = jwt.sign({ sub: person.id, sv: person.sessionVersion, kind }, secret(), {
    expiresIn: Math.floor(maxAgeMs / 1000),
  });

  res.cookie(cookie, token, { httpOnly: true, secure, sameSite: "lax", path, maxAge: maxAgeMs });
  res.cookie(CSRF_COOKIE, crypto.randomBytes(24).toString("base64url"), {
    httpOnly: false, // the panel reads it
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs,
  });
};

export const endSession = (res, kind) => {
  const { cookie, path } = SESSIONS[kind];
  res.clearCookie(cookie, { path });
};

// Returns the token's contents, or null if it's missing, expired or forged.
export const readSession = (req, kind) => {
  const token = req.cookies?.[SESSIONS[kind].cookie];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret());
    return payload.kind === kind ? payload : null;
  } catch {
    return null;
  }
};
