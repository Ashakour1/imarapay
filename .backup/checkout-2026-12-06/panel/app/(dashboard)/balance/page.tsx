"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Alert, Card, CardHeader, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { ExportButton } from "@/components/export-button";

type BalanceData = {
  mode: "test" | "live";
  balances: { currency: string; balance: number }[];
  ledger: { id: number; kind: string; reference_id: string; description: string; currency: string; amount: number; created_at: string }[];
};

export default function BalancePage() {
  const { mode } = useMode();
  const [data, setData] = useState<BalanceData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<BalanceData>(`/balance?mode=${mode}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [mode]);

  return (
    <>
      <PageHeader
        title="Balance"
        description="Money ImaraPay holds for you, after fees and refunds. Payouts to your bank or wallet come next."
        action={<ExportButton path={`/exports/balance?mode=${mode}`} label="Export history" onError={setError} />}
      />
      {error ? <Alert>{error}</Alert> : null}
      {!data ? (
        <Spinner />
      ) : (
        <div className="grid gap-6">
          {data.balances.length === 0 ? (
            <Card>
              <EmptyState title="No balance yet" body={mode === "test" ? "Send a test payment and its net amount lands here." : "Your first live payment will show up here."} />
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.balances.map((b) => (
                <div key={b.currency} className="rounded-2xl border border-ink-100 bg-white p-5">
                  <p className="text-sm text-ink-500">{b.currency} balance</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-navy-900 tabular-nums">{formatMoney(b.balance, b.currency)}</p>
                  <p className="mt-1 text-xs text-ink-400">Pending settlement</p>
                </div>
              ))}
            </div>
          )}

          {data.ledger.length ? (
            <Card>
              <CardHeader title="Balance history" description="Every change to your balance, newest first." />
              <ul className="divide-y divide-ink-100">
                {data.ledger.map((l) => (
                  <li key={l.id} className="flex items-center gap-4 px-5 py-3 text-sm sm:px-6">
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${l.amount >= 0 ? "bg-brand-50 text-brand-700" : "bg-ink-100 text-ink-600"}`}
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={l.amount >= 0 ? "M12 5v14M5 12l7 7 7-7" : "M12 19V5M5 12l7-7 7 7"} />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink-900">{l.kind === "refund" ? "Refund" : "Payment received, after fee"}</span>
                      <span className="block truncate text-xs text-ink-500">
                        {l.kind === "refund" ? l.description : (
                          <Link href={`/transactions/${l.reference_id}`} className="font-mono hover:text-navy-700 hover:underline">
                            {l.reference_id}
                          </Link>
                        )}
                        {" · "}
                        {formatDate(l.created_at, true)}
                      </span>
                    </span>
                    <span className={`font-semibold tabular-nums ${l.amount >= 0 ? "text-brand-700" : "text-ink-900"}`}>{formatMoney(l.amount, l.currency, { sign: true })}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
