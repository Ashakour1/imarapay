import prisma from "../db/prisma.js";

// Payout accounts: each currency has at most one default account (the database enforces it).

// Makes this account the default for its currency; the old default steps down first.
export const makeDefault = (account) =>
  prisma.$transaction([
    prisma.payoutAccount.updateMany({
      where: { merchantId: account.merchantId, currency: account.currency, isDefault: true, NOT: { id: account.id } },
      data: { isDefault: false },
    }),
    prisma.payoutAccount.update({ where: { id: account.id }, data: { isDefault: true } }),
  ]);

// Deletes an account. If it was the default, the oldest other account in that currency takes over.
export const removePayoutAccount = async (account) => {
  await prisma.payoutAccount.delete({ where: { id: account.id } });

  if (account.isDefault) {
    const next = await prisma.payoutAccount.findFirst({
      where: { merchantId: account.merchantId, currency: account.currency },
      orderBy: { createdAt: "asc" },
    });
    if (next) await makeDefault(next);
  }
};

// ─────────── Payouts: money sent out of a business's balance ───────────

const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, publicCode: code });
};

const PAID = ["succeeded", "refunded", "partially_refunded"];
const WALLET_NAMES = { evc_plus: "EVC Plus", zaad: "Zaad", sahal: "Sahal", mpesa: "M-Pesa", airtel_money: "Airtel Money", mtn_momo: "MTN MoMo" };

// What a business can still pay out, per currency: net of fees, minus refunds, minus payouts not rejected,
// plus or minus balance adjustments staff applied.
// A payment whose fee ate the whole amount adds nothing (it never takes money away).
export const balancesFor = async (merchantId, mode, db = prisma) => {
  const paid = { merchantId, mode, status: { in: PAID } };
  const [ins, refunds, outs, adjustments] = await Promise.all([
    db.transaction.groupBy({ by: ["currency"], where: { ...paid, netAmount: { gt: 0 } }, _sum: { netAmount: true } }),
    db.transaction.groupBy({ by: ["currency"], where: { ...paid, amountRefunded: { gt: 0 } }, _sum: { amountRefunded: true } }),
    db.payout.groupBy({ by: ["currency"], where: { merchantId, mode, status: { not: "rejected" } }, _sum: { amount: true } }),
    db.balanceAdjustment.groupBy({ by: ["currency"], where: { merchantId, mode, status: "applied" }, _sum: { amount: true } }),
  ]);
  const balances = new Map(ins.map((s) => [s.currency, Number(s._sum.netAmount ?? 0n)]));
  for (const r of refunds) balances.set(r.currency, (balances.get(r.currency) ?? 0) - Number(r._sum.amountRefunded ?? 0n));
  for (const p of outs) balances.set(p.currency, (balances.get(p.currency) ?? 0) - Number(p._sum.amount ?? 0n));
  for (const a of adjustments) balances.set(a.currency, (balances.get(a.currency) ?? 0) + Number(a._sum.amount ?? 0n));
  return balances;
};

// Every change to the balance, newest first: payments in (after fee), refunds and payouts out.
// `take` limits how many payments and payouts are read; leave it out for the full history (exports).
export const ledgerFor = async (merchantId, mode, take) => {
  const [rows, payouts, adjustments] = await Promise.all([
    prisma.transaction.findMany({ where: { merchantId, mode, status: { in: PAID } }, orderBy: { createdAt: "desc" }, take }),
    prisma.payout.findMany({ where: { merchantId, mode, status: { not: "rejected" } }, orderBy: { createdAt: "desc" }, take }),
    prisma.balanceAdjustment.findMany({ where: { merchantId, mode, status: "applied" }, orderBy: { createdAt: "desc" }, take }),
  ]);
  return [
    ...rows.flatMap((t) => [
      ...(t.netAmount <= 0n ? [] : [{ kind: "payment", reference_id: t.id, description: t.description ?? "", currency: t.currency, amount: Number(t.netAmount), created_at: t.succeededAt ?? t.createdAt }]),
      ...(t.amountRefunded > 0n ? [{ kind: "refund", reference_id: t.id, description: `Refund of ${t.id}`, currency: t.currency, amount: -Number(t.amountRefunded), created_at: t.updatedAt }] : []),
    ]),
    ...payouts.map((p) => ({ kind: "payout", reference_id: p.id, description: `Payout to ${p.accountLabel}`, currency: p.currency, amount: -Number(p.amount), created_at: p.createdAt })),
    ...adjustments.map((a) => ({ kind: "adjustment", reference_id: a.id, description: a.reason, currency: a.currency, amount: Number(a.amount), created_at: a.decidedAt ?? a.createdAt })),
  ].sort((a, b) => b.created_at - a.created_at);
};

// "EVC Plus ••1234 · Shop Ltd"
const labelFor = (a) => `${a.bankName ?? WALLET_NAMES[a.walletProvider] ?? a.walletProvider ?? "Account"} ••${a.accountLast4} · ${a.accountName}`;

// Asks for a payout to the default account of that currency. A lock per business stops two
// requests at the same moment from paying out the same money twice.
export const requestPayout = async ({ merchantId, memberId, mode, currency, amount }) => {
  const account = await prisma.payoutAccount.findFirst({ where: { merchantId, currency, isDefault: true } });
  if (!account) fail(400, "no_payout_account", `Add a ${currency} payout account first.`);
  if (mode === "live" && !account.verifiedAt) fail(400, "payout_account_unverified", `Your ${currency} payout account is waiting for ImaraPay to verify it.`);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${merchantId}:${mode}`}))`;
    const available = (await balancesFor(merchantId, mode, tx)).get(currency) ?? 0;
    if (amount > available) fail(400, "insufficient_balance", "That's more than your available balance.");

    return tx.payout.create({
      data: { merchantId, mode, currency, amount, payoutAccountId: account.id, accountLabel: labelFor(account), requestedBy: memberId },
    });
  });
};

// What the panel and the admin console show for a payout.
export const toPayout = (p) => ({
  id: p.id,
  mode: p.mode,
  currency: p.currency,
  amount: Number(p.amount),
  account: p.accountLabel,
  status: p.status,
  reference: p.reference,
  note: p.note,
  reviewed_at: p.reviewedAt,
  created_at: p.createdAt,
});
