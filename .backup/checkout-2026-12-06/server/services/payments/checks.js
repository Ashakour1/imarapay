import prisma from "../../db/prisma.js";
import { connectionFor } from "../../gateways/credentials.js";
import { effectiveLimits } from "../pricing.service.js";
import { startOfTodayUtc } from "../risk.service.js";
import { PaymentError } from "./errors.js";

// Everything that must be true before a customer gets a payment prompt.
// Each check throws a PaymentError with a clear message.

/** Payment methods a customer can use right now, in this mode and currency (optionally only `allowed`). */
export const availableMethods = ({ mode, currency, allowed = [] }) =>
  prisma.provider.findMany({
    where: {
      status: "active",
      currencies: { has: currency },
      ...(mode === "live" ? { liveEnabled: true } : { testEnabled: true }),
      ...(allowed.length ? { code: { in: allowed } } : {}),
    },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

function checkBusiness(merchant, mode) {
  if (merchant.status === "closed") throw new PaymentError(403, "account_closed", "This business account is closed.");
  if (mode === "live" && merchant.status !== "active") throw new PaymentError(403, "account_inactive", "This business isn't active for live payments yet.");
}

function checkAmount(provider, amount) {
  if (amount < Number(provider.minAmount)) throw new PaymentError(400, "amount_too_small", `${provider.name} payments must be at least ${provider.minAmount} (smallest unit).`);
  if (provider.maxAmount !== null && amount > Number(provider.maxAmount)) throw new PaymentError(400, "amount_too_large", `${provider.name} payments can be at most ${provider.maxAmount} (smallest unit).`);
}

/** Total of the business's payments since `since` that count towards limits. */
const usedSince = (merchant, mode, currency, since) =>
  prisma.transaction.aggregate({
    where: { merchantId: merchant.id, mode, currency, status: { in: ["pending", "succeeded"] }, createdAt: { gte: since } },
    _sum: { amount: true },
    _count: true,
  });

async function checkLimits(merchant, mode, currency, amount) {
  const limits = await effectiveLimits({ merchantId: merchant.id, currency });

  if (limits.maxPerTransaction !== null && amount > Number(limits.maxPerTransaction)) {
    throw new PaymentError(400, "limit_exceeded", "This payment is larger than the business's limit per payment.");
  }

  if (limits.maxDailyVolume !== null || limits.maxDailyCount !== null) {
    const today = await usedSince(merchant, mode, currency, startOfTodayUtc());
    if (limits.maxDailyVolume !== null && Number(today._sum.amount ?? 0) + amount > Number(limits.maxDailyVolume)) {
      throw new PaymentError(400, "limit_exceeded", "This payment would go over the business's daily limit.");
    }
    if (limits.maxDailyCount !== null && today._count + 1 > limits.maxDailyCount) {
      throw new PaymentError(400, "limit_exceeded", "The business has reached its number of payments for today.");
    }
  }

  if (limits.maxMonthlyVolume !== null) {
    const monthStart = startOfTodayUtc();
    monthStart.setUTCDate(1);
    const month = await usedSince(merchant, mode, currency, monthStart);
    if (Number(month._sum.amount ?? 0) + amount > Number(limits.maxMonthlyVolume)) {
      throw new PaymentError(400, "limit_exceeded", "This payment would go over the business's monthly limit for its plan.");
    }
  }
}

/** Runs every check. Returns the payment method and who will handle it. */
export async function checkPayment({ merchant, mode, method, amount, currency }) {
  console.log("checkPayment", merchant, mode, method, amount, currency);
  checkBusiness(merchant, mode);

  const [provider] = await availableMethods({ mode, currency, allowed: [method] });
  if (!provider) throw new PaymentError(400, "method_unavailable", `This payment method isn't available for ${currency} right now.`);

  const connection = await connectionFor(provider, mode);
  if (!connection) throw new PaymentError(503, "provider_not_connected", `Live payments through ${provider.name} aren't connected yet. Use a test key.`);

  checkAmount(provider, amount);
  await checkLimits(merchant, mode, currency, amount);

  return { provider, connection };
}
