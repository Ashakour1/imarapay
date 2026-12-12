import crypto from "node:crypto";

// SHA-256 as hex. Used to store fingerprints of secrets (tokens, API keys) and files,
// so the database never holds the secret itself.
export const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

// A random secret that's safe in URLs, e.g. for reset links and API keys.
export const randomSecret = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
