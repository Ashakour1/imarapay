import crypto from "node:crypto";

// Public ids like "cs_8HxQ2…" or "txn_4kT…": a short prefix says what it is, the rest is random.
// Checkout ids are the only thing protecting a payment page, so they're long and unguessable.
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export const newId = (prefix, length = 24) => {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
};
