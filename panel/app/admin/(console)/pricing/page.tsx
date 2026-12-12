"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin, type FeeRule } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { pct } from "@/lib/gateways";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/admin/confirm";
import { ButtonLink, Callout } from "@/components/admin/page-parts";

export default function PricingPage() {
  const { me } = useAdmin();
  const finance = can(me.role, "finance");
  const [rules, setRules] = useState<FeeRule[] | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<FeeRule | null>(null);

  const load = useCallback(async () => setRules((await adminApi<{ data: FeeRule[] }>("/pricing")).data), []);
  useEffect(() => {
    adminApi<{ data: FeeRule[] }>("/pricing")
      .then((r) => setRules(r.data))
      .catch((e) => setError(e.message));
  }, []);

  const defaults = rules?.filter((r) => !r.merchantId) ?? [];
  const custom = rules?.filter((r) => r.merchantId) ?? [];

  return (
    <>
      <PageHeader
        title="Pricing"
        description="What businesses pay ImaraPay for each payment."
        action={finance ? <ButtonLink href="/admin/pricing/new">Add price</ButtonLink> : null}
      />
      <div className="grid gap-6">
        <Callout tone="blue" title="How fees work">
          A business pays the gateway fee plus ImaraPay&apos;s commission. These are ImaraPay&apos;s commissions. The most specific one wins: a business&apos;s own for that currency, then
          its own for any currency, then the platform default. Switch the commission off for a whole gateway on its gateway page.
        </Callout>
        {error ? <Alert>{error}</Alert> : null}
        {!rules ? (
          <Spinner />
        ) : (
          <>
            <Card>
              <CardHeader title="Platform defaults" description="ImaraPay's commission for every business, unless it has its own." />
              <RuleTable rules={defaults} finance={finance} onDelete={setDeleting} />
            </Card>
            <Card>
              <CardHeader title="Business prices" description="Discounts or custom deals for one business." />
              {custom.length ? (
                <RuleTable rules={custom} finance={finance} onDelete={setDeleting} showMerchant />
              ) : (
                <EmptyState
                  title="No business prices"
                  body="Every business pays the platform default. Add a price to give one business a different rate."
                  action={
                    finance ? (
                      <ButtonLink href="/admin/pricing/new" variant="secondary">
                        Add price
                      </ButtonLink>
                    ) : undefined
                  }
                />
              )}
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this price?"
        confirmLabel="Delete price"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await adminApi(`/pricing/${deleting.id}`, { method: "DELETE" });
          setDeleting(null);
          await load();
        }}
      >
        {deleting
          ? `${deleting.merchantName ?? "Every business"} will pay the next most specific price for ${deleting.methodName ?? deleting.method}${deleting.currency ? ` in ${deleting.currency}` : ""}. Payments already made keep the fee they were charged.`
          : ""}
      </ConfirmDialog>
    </>
  );
}

function RuleTable({ rules, finance, onDelete, showMerchant = false }: { rules: FeeRule[]; finance: boolean; onDelete: (r: FeeRule) => void; showMerchant?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-ink-100 text-xs text-ink-500">
          <tr>
            {showMerchant ? <th className="px-5 py-2.5 font-medium sm:px-6">Business</th> : null}
            <th className={`py-2.5 font-medium ${showMerchant ? "px-3" : "px-5 sm:px-6"}`}>Gateway</th>
            <th className="px-3 py-2.5 font-medium">Currency</th>
            <th className="px-3 py-2.5 text-right font-medium">ImaraPay commission</th>
            <th className="px-3 py-2.5 text-right font-medium">Gateway fee</th>
            <th className="px-3 py-2.5 text-right font-medium">Business pays</th>
            <th className="px-3 py-2.5 font-medium">Note</th>
            <th className="px-5 py-2.5 sm:px-6" />
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rules.map((r) => {
            const total = r.commissionBps === null ? null : r.percentBps + r.commissionBps;
            const isDefault = !r.merchantId && !r.currency;
            const unit = r.currency ?? "USD";
            return (
              <tr key={r.id} className="hover:bg-ink-50/60">
                {showMerchant ? (
                  <td className="px-5 py-3 sm:px-6">
                    <Link href={`/admin/merchants/${r.merchantId}`} className="font-medium text-ink-900 hover:text-navy-700">
                      {r.merchantName}
                    </Link>
                  </td>
                ) : null}
                <td className={`py-3 ${showMerchant ? "px-3" : "px-5 sm:px-6"}`}>
                  <span className="font-medium text-ink-900">{r.methodName ?? r.method}</span>
                  {isDefault ? (
                    <span className="ml-2">
                      <Badge>Default</Badge>
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-3 text-ink-700">{r.currency ?? "All"}</td>
                <td className="px-3 py-3 text-right font-semibold text-ink-900 tabular-nums">
                  {pct(r.percentBps)}
                  {r.fixedAmount ? <span className="font-normal text-ink-500"> + {formatMoney(r.fixedAmount, unit)}</span> : null}
                </td>
                <td className="px-3 py-3 text-right text-ink-600 tabular-nums">{r.commissionBps === null ? "—" : pct(r.commissionBps)}</td>
                <td className="px-3 py-3 text-right text-ink-900 tabular-nums">{total === null ? "—" : pct(total)}</td>
                <td className="max-w-48 truncate px-3 py-3 text-xs text-ink-500" title={r.note ?? undefined}>
                  {r.note ?? ""} <span className="text-ink-400">· {formatDate(r.updatedAt)}</span>
                </td>
                <td className="px-5 py-3 text-right sm:px-6">
                  {finance ? (
                    <span className="inline-flex gap-1">
                      <ButtonLink href={`/admin/pricing/${r.id}`} variant="ghost" size="sm">
                        Edit
                      </ButtonLink>
                      {!isDefault ? (
                        <Button variant="ghost" size="sm" onClick={() => onDelete(r)}>
                          Delete
                        </Button>
                      ) : null}
                    </span>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
