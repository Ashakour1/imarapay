import type { Tone } from "@/components/ui";

// Manual reconciliation: staff tick off each of our successful payments for one gateway, day and
// currency against the operator's portal or statement, enter the operator's total, then close.

export type ReconState = "unchecked" | "confirmed" | "missing" | "amount_differs";

export const STATES: Record<ReconState, { label: string; hint: string; tone: Tone }> = {
  unchecked: { label: "To check", hint: "Not compared with the operator yet", tone: "gray" },
  confirmed: { label: "Confirmed", hint: "The operator shows it, same amount", tone: "green" },
  missing: { label: "Missing at operator", hint: "The operator has no record of it", tone: "red" },
  amount_differs: { label: "Amount differs", hint: "The operator shows a different amount", tone: "amber" },
};

export const STATE_ORDER: ReconState[] = ["unchecked", "confirmed", "missing", "amount_differs"];

export type ReconRun = {
  id: string;
  provider_code: string;
  provider_name: string;
  mode: "test" | "live";
  day: string; // YYYY-MM-DD (UTC)
  currency: string;
  status: "open" | "closed";
  operator_total: number | null;
  operator_count: number | null;
  note: string | null;
  payments: number;
  our_total: number;
  difference: number | null;
  count_difference: number | null;
  counts: Record<ReconState, number>;
  created_by_name: string | null;
  created_at: string;
  closed_by_name: string | null;
  closed_at: string | null;
};

export type ReconTodo = { provider_code: string; provider_name: string; currency: string; day: string; payments: number; total: number };

export type ReconItem = {
  id: string;
  state: ReconState;
  operator_amount: number | null;
  note: string | null;
  checked_by_name: string | null;
  checked_at: string | null;
  transaction_id: string;
  amount: number;
  currency: string;
  status: string;
  provider_ref: string | null;
  customer_phone: string | null;
  reference: string | null;
  succeeded_at: string;
  merchant_id: string;
  merchant_name: string;
};

/** "2026-12-05" → "5 Dec 2026", without the browser's time zone shifting the day. */
export function formatDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Where a run stands, in one badge. */
export function runResult(r: ReconRun): { label: string; tone: Tone } {
  const problems = r.counts.missing + r.counts.amount_differs;
  const off = (r.difference ?? 0) !== 0 || (r.count_difference ?? 0) !== 0;
  if (r.status === "closed") return problems || off ? { label: "Closed with differences", tone: "amber" } : { label: "Balanced", tone: "green" };
  if (r.counts.unchecked) return { label: `${r.counts.unchecked} to check`, tone: "blue" };
  return problems || off ? { label: "Differences found", tone: "red" } : { label: "Ready to close", tone: "green" };
}
