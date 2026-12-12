import { sha256 } from "./crypto.js";

// Customer phone numbers. We keep three forms:
//   masked    "+252 61 ••• 1234"  to show in the dashboard
//   encrypted                     to send to the operator (see utils/secrets.js)
//   hashed                        to find the same customer again without storing the number in the clear

// "+252 61-555 1234" -> "+252615551234". Returns null if it doesn't look like a phone number.
export const normalizePhone = (input) => {
  if (typeof input !== "string") return null;
  const digits = input.replace(/[\s().-]/g, "");
  const withPlus = digits.startsWith("+") ? digits : digits.startsWith("00") ? `+${digits.slice(2)}` : `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(withPlus) ? withPlus : null;
};

export const maskPhone = (phone) => `${phone.slice(0, 4)} ${phone.slice(4, 6)} ••• ${phone.slice(-4)}`;

// Hashed per business, so the same number at two businesses can't be linked.
export const hashPhone = (merchantId, phone) => sha256(`${merchantId}:${phone}`);
