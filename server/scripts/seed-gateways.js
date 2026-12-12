// Adds the payment gateways, their starting operator rates, default prices and plans.
//
//   npm run seed:gateways
//
// Safe to run again: gateway details are refreshed, but rates and prices that already
// exist are left alone (they may have been changed in the admin console).
import prisma from "../db/prisma.js";

// Plans. Amounts in cents: 100000 = $1,000.
const tiers = [
  { code: "starter", name: "Starter", description: "For new businesses. Lower limits while we get to know you.", maxPerTransaction: 100000n, maxMonthlyVolume: 5000000n, sort: 1 },
  { code: "business", name: "Business", description: "For established businesses with steady volume.", maxPerTransaction: 1000000n, maxMonthlyVolume: 50000000n, sort: 2 },
  { code: "enterprise", name: "Enterprise", description: "Custom limits and pricing, agreed with ImaraPay.", maxPerTransaction: null, maxMonthlyVolume: null, sort: 3 },
];

// commissionBps = what the operator charges us; feeBps + feeFixed = what businesses pay us.
const gateways = [
  { code: "evc_plus", name: "EVC Plus", operator: "Hormuud Telecom", country: "SO", type: "mobile_money", currencies: ["USD"], logo: "/logos/evcplus.webp", minAmount: 10n, maxAmount: 500000n, commissionBps: 100, feeBps: 250, feeFixed: 10n },
  { code: "zaad", name: "Zaad", operator: "Telesom", country: "SO", type: "mobile_money", currencies: ["USD"], logo: null, minAmount: 10n, maxAmount: 500000n, commissionBps: 100, feeBps: 250, feeFixed: 10n },
  { code: "sahal", name: "Sahal", operator: "Golis Telecom", country: "SO", type: "mobile_money", currencies: ["USD"], logo: null, minAmount: 10n, maxAmount: 300000n, commissionBps: 100, feeBps: 250, feeFixed: 10n },
  { code: "mpesa", name: "M-Pesa", operator: "Safaricom", country: "KE", type: "mobile_money", currencies: ["KES"], logo: "/logos/mpesa.png", minAmount: 1000n, maxAmount: 25000000n, commissionBps: 150, feeBps: 300, feeFixed: 0n },
  { code: "card", name: "Cards", operator: "Visa and Mastercard", country: "SO", type: "card", currencies: ["USD"], logo: null, minAmount: 100n, maxAmount: 1000000n, commissionBps: 290, feeBps: 390, feeFixed: 30n },
];

for (const t of tiers) await prisma.tier.upsert({ where: { code: t.code }, create: t, update: t });

for (const [i, g] of gateways.entries()) {
  const { commissionBps, feeBps, feeFixed, ...details } = g;

  await prisma.provider.upsert({
    where: { code: g.code },
    create: { ...details, status: "active", testEnabled: true, liveEnabled: false, sort: i + 1 },
    update: { ...details, sort: i + 1 },
  });

  if ((await prisma.providerCommission.count({ where: { providerCode: g.code } })) === 0) {
    await prisma.providerCommission.create({ data: { providerCode: g.code, percentBps: commissionBps, note: "Starting rate", validFrom: new Date("2026-01-01") } });
  }

  if ((await prisma.feeRule.count({ where: { method: g.code, merchantId: null, currency: null } })) === 0) {
    await prisma.feeRule.create({ data: { method: g.code, percentBps: feeBps, fixedAmount: feeFixed, minFee: 5n, note: "Platform default" } });
  }
}

const pct = (bps) => `${bps / 100}%`;
console.log("\nPlans:", tiers.map((t) => t.name).join(", "));
console.table(gateways.map((g) => ({ code: g.code, name: g.name, currencies: g.currencies.join(","), "operator takes": pct(g.commissionBps), "we charge": `${pct(g.feeBps)}${g.feeFixed ? ` + ${g.feeFixed}¢` : ""}` })));
console.log("Test mode is on for every gateway; live mode stays off until live credentials are added.\n");

await prisma.$disconnect();
