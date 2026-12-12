// Amounts are stored as whole numbers in the smallest unit (2500 = $25.00).
// Decimal places per currency; keep in step with panel/lib/money.ts.
export const DECIMALS = { USD: 2, KES: 2, UGX: 0, TZS: 2, RWF: 0, ETB: 2, SOS: 2 };

const places = (currency) => DECIMALS[currency] ?? 2;

/** 2500, "USD" → "25.00" */
export const toMajor = (minor, currency) => (Number(minor) / 10 ** places(currency)).toFixed(places(currency));

/** 25.5 or "25.50", "USD" → 2550 */
export const toMinor = (major, currency) => Math.round(Number(major) * 10 ** places(currency));
