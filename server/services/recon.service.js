import prisma from "../db/prisma.js";

// Manual reconciliation: for one gateway, one UTC day, one currency and mode, staff tick off each of
// our successful payments against the operator's portal or statement, enter the operator's total for
// the day, and close the run when every payment is checked.

export class ReconError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Payments that went through at the operator (refunds happen later, on our side). */
export const SETTLED = ["succeeded", "refunded", "partially_refunded"];
export const STATES = ["unchecked", "confirmed", "missing", "amount_differs"];
const DAY_MS = 86_400_000;

/** "2026-12-05" → the Date at 00:00 UTC that day. */
export const parseDay = (day) => {
  const d = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new ReconError(400, "Pick a valid day");
  return d;
};
const dayString = (d) => d.toISOString().slice(0, 10);
const nameOf = (u) => u?.fullName ?? null;

/** Our settled payments for this gateway, day, currency and mode. */
const paymentsFor = ({ providerCode, mode, currency, day }) =>
  prisma.transaction.findMany({
    where: { method: providerCode, mode, currency, status: { in: SETTLED }, succeededAt: { gte: day, lt: new Date(day.getTime() + DAY_MS) } },
    select: { id: true },
  });

/** Totals for a set of runs: how many payments, their sum, and how many in each state. */
const totalsFor = async (runIds) => {
  if (!runIds.length) return new Map();
  const [states, sums] = await Promise.all([
    prisma.reconItem.groupBy({ by: ["runId", "state"], where: { runId: { in: runIds } }, _count: true }),
    prisma.$queryRaw`
      SELECT ri.run_id AS "runId", COUNT(*)::int AS payments, COALESCE(SUM(t.amount), 0)::bigint AS total
      FROM recon_items ri JOIN transactions t ON t.id = ri.transaction_id
      WHERE ri.run_id = ANY(${runIds}::uuid[])
      GROUP BY ri.run_id`,
  ]);
  const out = new Map(runIds.map((id) => [id, { payments: 0, total: 0, counts: Object.fromEntries(STATES.map((s) => [s, 0])) }]));
  for (const s of sums) Object.assign(out.get(s.runId), { payments: s.payments, total: Number(s.total) });
  for (const g of states) out.get(g.runId).counts[g.state] = g._count;
  return out;
};

const runInclude = { provider: { select: { name: true } }, opener: { select: { fullName: true } }, closer: { select: { fullName: true } } };

const toRun = (r, t) => {
  const operatorTotal = r.operatorTotal === null ? null : Number(r.operatorTotal);
  return {
    id: r.id,
    provider_code: r.providerCode,
    provider_name: r.provider?.name ?? r.providerCode,
    mode: r.mode,
    day: dayString(r.day),
    currency: r.currency,
    status: r.status,
    operator_total: operatorTotal,
    operator_count: r.operatorCount,
    note: r.note,
    payments: t.payments,
    our_total: t.total,
    difference: operatorTotal === null ? null : operatorTotal - t.total,
    count_difference: r.operatorCount === null ? null : r.operatorCount - t.payments,
    counts: t.counts,
    created_by_name: nameOf(r.opener),
    created_at: r.createdAt,
    closed_by_name: nameOf(r.closer),
    closed_at: r.closedAt,
  };
};

const loadRun = async (id) => {
  const run = await prisma.reconRun.findUnique({ where: { id }, include: runInclude });
  if (!run) throw new ReconError(404, "Reconciliation not found");
  return run;
};
const mustBeOpen = (run) => {
  if (run.status !== "open") throw new ReconError(409, "This reconciliation is closed. Reopen it to make changes.");
};

/** Runs, newest day first, plus the days that have payments but no run yet ("to do"). */
export const listRuns = async ({ mode, status }) => {
  const runs = await prisma.reconRun.findMany({
    where: { mode, ...(status ? { status } : {}) },
    include: runInclude,
    orderBy: [{ day: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  const totals = await totalsFor(runs.map((r) => r.id));

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - 30 * DAY_MS);
  const todo = await prisma.$queryRaw`
    SELECT t.method AS provider_code, p.name AS provider_name, t.currency,
           to_char((t.succeeded_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day,
           COUNT(*)::int AS payments, SUM(t.amount)::bigint AS total
    FROM transactions t JOIN providers p ON p.code = t.method
    WHERE t.mode = ${mode}::mode
      AND t.status::text = ANY(${SETTLED})
      AND t.succeeded_at >= ${since} AND t.succeeded_at < ${today}
      AND NOT EXISTS (
        SELECT 1 FROM recon_runs r
        WHERE r.provider_code = t.method AND r.mode = t.mode AND r.currency = t.currency
          AND r.day = (t.succeeded_at AT TIME ZONE 'UTC')::date)
    GROUP BY 1, 2, 3, 4
    ORDER BY 4 DESC, 2
    LIMIT 60`;

  return {
    data: runs.map((r) => toRun(r, totals.get(r.id))),
    todo: todo.map((t) => ({ ...t, total: Number(t.total) })),
  };
};

/** Starts a run (or returns the one that already exists for that gateway/day/currency/mode). */
export const startRun = async ({ providerCode, mode, currency, day: rawDay, userId }) => {
  const day = parseDay(rawDay);
  if (day.getTime() > Date.now()) throw new ReconError(400, "You can't reconcile a day that hasn't started");
  const provider = await prisma.provider.findUnique({ where: { code: providerCode }, select: { code: true } });
  if (!provider) throw new ReconError(400, "Unknown gateway");

  const key = { providerCode, mode, day, currency };
  const existing = await prisma.reconRun.findUnique({ where: { providerCode_mode_day_currency: key }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };

  const payments = await paymentsFor(key);
  const run = await prisma.reconRun.create({
    data: { ...key, createdBy: userId, items: { create: payments.map((p) => ({ transactionId: p.id })) } },
    select: { id: true },
  });
  return { id: run.id, created: true, payments: payments.length };
};

/** One run with its payments. `state` filters the list. */
export const getRun = async (id, { state } = {}) => {
  const run = await loadRun(id);
  const totals = await totalsFor([id]);
  const items = await prisma.reconItem.findMany({
    where: { runId: id, ...(state ? { state } : {}) },
    include: {
      checker: { select: { fullName: true } },
      transaction: {
        select: { id: true, amount: true, currency: true, status: true, providerRef: true, customerPhone: true, reference: true, succeededAt: true, merchantId: true, merchant: { select: { legalName: true, tradingName: true } } },
      },
    },
    orderBy: { transaction: { succeededAt: "asc" } },
  });

  return {
    run: toRun(run, totals.get(id)),
    items: items.map((i) => ({
      id: i.id,
      state: i.state,
      operator_amount: i.operatorAmount === null ? null : Number(i.operatorAmount),
      note: i.note,
      checked_by_name: nameOf(i.checker),
      checked_at: i.checkedAt,
      transaction_id: i.transaction.id,
      amount: Number(i.transaction.amount),
      currency: i.transaction.currency,
      status: i.transaction.status,
      provider_ref: i.transaction.providerRef,
      customer_phone: i.transaction.customerPhone,
      reference: i.transaction.reference,
      succeeded_at: i.transaction.succeededAt,
      merchant_id: i.transaction.merchantId,
      merchant_name: i.transaction.merchant.tradingName || i.transaction.merchant.legalName,
    })),
  };
};

/** The operator's own total and count for the day. */
export const updateRun = async (id, { operatorTotal, operatorCount }) => {
  const run = await loadRun(id);
  mustBeOpen(run);
  await prisma.reconRun.update({
    where: { id },
    data: { ...(operatorTotal !== undefined ? { operatorTotal } : {}), ...(operatorCount !== undefined ? { operatorCount } : {}) },
  });
};

/** Marks one or more payments in an open run. "unchecked" undoes a mark. */
export const markItems = async (id, { ids, state, operatorAmount, note, userId }) => {
  const run = await loadRun(id);
  mustBeOpen(run);
  if (state === "amount_differs" && (operatorAmount === undefined || operatorAmount === null)) throw new ReconError(400, "Enter the amount the operator shows");
  if ((state === "missing" || state === "amount_differs") && !note) throw new ReconError(400, "Add a note saying what you found");

  const unchecked = state === "unchecked";
  const { count } = await prisma.reconItem.updateMany({
    where: { runId: id, id: { in: ids } },
    data: {
      state,
      operatorAmount: state === "amount_differs" ? operatorAmount : null,
      note: unchecked || state === "confirmed" ? (note ?? null) : note,
      checkedBy: unchecked ? null : userId,
      checkedAt: unchecked ? null : new Date(),
    },
  });
  return count;
};

/** Adds payments that settled for that day after the run was started. */
export const refreshRun = async (id) => {
  const run = await loadRun(id);
  mustBeOpen(run);
  const payments = await paymentsFor(run);
  const { count } = await prisma.reconItem.createMany({ data: payments.map((p) => ({ runId: id, transactionId: p.id })), skipDuplicates: true });
  return count;
};

/** Signs a run off: every payment checked and the operator's total entered. */
export const closeRun = async (id, { note, userId }) => {
  const run = await loadRun(id);
  mustBeOpen(run);
  const t = (await totalsFor([id])).get(id);
  if (t.counts.unchecked) throw new ReconError(409, `${t.counts.unchecked} payment${t.counts.unchecked === 1 ? " is" : "s are"} still unchecked`);
  if (run.operatorTotal === null) throw new ReconError(409, "Enter the operator's total for the day first");
  const problems = t.counts.missing + t.counts.amount_differs;
  const off = Number(run.operatorTotal) !== t.total || (run.operatorCount !== null && run.operatorCount !== t.payments);
  if ((problems || off) && !note) throw new ReconError(400, "There are differences. Add a note explaining them before closing.");
  await prisma.reconRun.update({ where: { id }, data: { status: "closed", note: note ?? null, closedBy: userId, closedAt: new Date() } });
  return { problems, off };
};

export const reopenRun = async (id) => {
  const run = await loadRun(id);
  if (run.status === "open") return;
  await prisma.reconRun.update({ where: { id }, data: { status: "open", closedBy: null, closedAt: null } });
};

export const deleteRun = async (id) => {
  const run = await loadRun(id);
  await prisma.reconRun.delete({ where: { id } });
  return run;
};
