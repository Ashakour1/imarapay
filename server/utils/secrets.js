import crypto from "node:crypto";

// Encrypts provider credentials before they're saved, with AES-256-GCM.
// The key is CREDENTIALS_KEY in .env (32 random bytes, base64). Someone who reads the
// database without that key sees only scrambled text.
//
// Stored format: "v1:<iv>:<auth tag>:<ciphertext>", each part base64.

const key = () => {
  const raw = process.env.CREDENTIALS_KEY;
  const buf = raw ? Buffer.from(raw, "base64") : null;
  if (!buf || buf.length !== 32) throw new Error("CREDENTIALS_KEY in .env must be 32 bytes, base64");
  return buf;
};

// object -> encrypted string
export const encryptJson = (value) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
};

// encrypted string -> object (throws if it was changed or the key is wrong)
export const decryptJson = (stored) => {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== "v1") throw new Error("Unknown credentials format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8"));
};
