"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Alert, Button, Card, CardHeader, EmptyState, Spinner } from "@/components/ui";
import { ConfirmDialog } from "./confirm";
import { ButtonLink } from "./page-parts";

export type Limit = {
  currency: string;
  maxPerTransaction: number | null;
  maxDailyVolume: number | null;
  maxDailyCount: number | null;
  note: string | null;
  updatedAt: string;
  updatedByName: string | null;
  usedToday: { volume: number; count: number };
};
export type LimitsResponse = { data: Limit[]; tier: { code: string; name: string; maxPerTransaction: number | null; maxMonthlyVolume: number | null } };

/** A merchant's caps per currency. Adding and editing open their own pages. */
export function LimitsCard({ merchantId, editable }: { merchantId: string; editable: boolean }) {
  const [res, setRes] = useState<LimitsResponse | null>(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Limit | null>(null);
  const base = `/admin/merchants/${merchantId}/limits`;

  const load = useCallback(async () => setRes(await adminApi<LimitsResponse>(`/merchants/${merchantId}/limits`)), [merchantId]);
  useEffect(() => {
    adminApi<LimitsResponse>(`/merchants/${merchantId}/limits`)
      .then(setRes)
      .catch((e) => setError(e.message));
  }, [merchantId]);

  const tier = res?.tier;

  return (
    <div className="grid gap-6">
      {tier ? (
        <Card>
          <CardHeader title={`Plan: ${tier.name}`} description="Used when the merchant has no limit of its own for a currency." />
          <dl className="grid gap-4 px-5 py-4 text-sm sm:grid-cols-2 sm:px-6">
            <div>
              <dt className="text-xs text-ink-500">Per payment</dt>
              <dd className="mt-0.5 font-medium text-ink-900 tabular-nums">{tier.maxPerTransaction === null ? "No cap" : formatMoney(tier.maxPerTransaction, "USD")}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Per month</dt>
              <dd className="mt-0.5 font-medium text-ink-900 tabular-nums">{tier.maxMonthlyVolume === null ? "No cap" : formatMoney(tier.maxMonthlyVolume, "USD")}</dd>
            </div>
          </dl>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="This merchant's own limits"
          description="Payments past these are refused. Daily totals reset at midnight UTC."
          action={
            editable ? (
              <ButtonLink href={`${base}/new`} size="sm">
                Add limit
              </ButtonLink>
            ) : null
          }
        />
        {error ? (
          <div className="px-5 pt-4 sm:px-6">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        {!res ? (
          <Spinner />
        ) : res.data.length === 0 ? (
          <EmptyState title="No limits of its own" body="The plan's limits apply." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {res.data.map((l) => (
              <li key={l.currency} className="flex flex-wrap items-start gap-4 px-5 py-4 sm:px-6">
                <span className="rounded-md bg-ink-100 px-2 py-1 text-xs font-semibold text-ink-700">{l.currency}</span>
                <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-ink-500">Per payment</dt>
                    <dd className="tabular-nums">{l.maxPerTransaction === null ? "No limit" : formatMoney(l.maxPerTransaction, l.currency)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Per day</dt>
                    <dd className="tabular-nums">{l.maxDailyVolume === null ? "No limit" : `${formatMoney(l.usedToday.volume, l.currency)} of ${formatMoney(l.maxDailyVolume, l.currency)}`}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Payments per day</dt>
                    <dd className="tabular-nums">{l.maxDailyCount === null ? "No limit" : `${l.usedToday.count} of ${l.maxDailyCount}`}</dd>
                  </div>
                  <div className="text-xs text-ink-500 sm:col-span-3">
                    {l.note ? `${l.note} · ` : ""}Set by {l.updatedByName ?? "staff"} {formatDate(l.updatedAt)}
                  </div>
                </dl>
                {editable ? (
                  <span className="flex gap-1">
                    <ButtonLink href={`${base}/${l.currency}`} variant="ghost" size="sm">
                      Edit
                    </ButtonLink>
                    <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setRemoving(l)}>
                      Remove
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove the ${removing?.currency} limit?`}
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await adminApi(`/merchants/${merchantId}/limits/${removing!.currency}`, { method: "DELETE" });
          setRemoving(null);
          await load();
        }}
      >
        Payments in {removing?.currency} go back to the plan&apos;s limits.
      </ConfirmDialog>
    </div>
  );
}
