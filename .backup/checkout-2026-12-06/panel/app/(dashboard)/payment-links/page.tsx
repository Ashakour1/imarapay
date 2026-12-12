"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { CHECKOUT_STATUS, type CheckoutSession } from "@/lib/checkout";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { ButtonLink, Callout } from "@/components/admin/page-parts";

export default function PaymentLinksPage() {
  const { mode } = useMode();
  const { me } = useSession();
  const [rows, setRows] = useState<CheckoutSession[] | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const canCreate = me.user.role !== "viewer";

  useEffect(() => {
    api<{ data: CheckoutSession[] }>(`/payment-links?mode=${mode}`)
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  }, [mode]);

  async function copy(s: CheckoutSession) {
    try {
      await navigator.clipboard.writeText(s.url);
      setCopied(s.id);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("Couldn't copy. Open the link and copy it from the address bar.");
    }
  }

  return (
    <>
      <PageHeader
        title="Payment links"
        description="A secure ImaraPay page where your customer pays with EVC Plus, Zaad, Sahal and more. Share the link by WhatsApp or SMS: no website needed."
        action={canCreate ? <ButtonLink href="/payment-links/new">Create payment link</ButtonLink> : null}
      />
      <div className="grid gap-4">
        <Callout tone="blue" title="Selling online too?">
          Your website can create the same page for each order: <span className="font-mono text-xs">POST /v1/checkout/sessions</span> with your secret key, then send the customer to the
          returned <span className="font-mono text-xs">url</span>. Those pages are listed here as well.
        </Callout>
        {error ? <Alert>{error}</Alert> : null}
        <Card>
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState
              title={mode === "test" ? "No test payment links yet" : "No payment links yet"}
              body="Create a link, open it, and pay it to see exactly what your customer sees."
              action={canCreate ? <ButtonLink href="/payment-links/new">Create payment link</ButtonLink> : undefined}
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-ink-900 tabular-nums">{formatMoney(s.amount, s.currency)}</span>
                      <Badge tone={CHECKOUT_STATUS[s.status].tone}>{CHECKOUT_STATUS[s.status].label}</Badge>
                      {s.source === "api" ? <Badge>From your website</Badge> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-ink-600">{s.description ?? s.reference ?? "No description"}</span>
                    <span className="block text-xs text-ink-400">
                      Created {formatDate(s.createdAt, true)} · {s.status === "paid" && s.paidAt ? `paid ${formatDate(s.paidAt, true)}` : `expires ${formatDate(s.expiresAt, true)}`}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {s.transactionId ? (
                      <ButtonLink href={`/transactions/${s.transactionId}`} variant="secondary" size="sm">
                        View payment
                      </ButtonLink>
                    ) : null}
                    {s.status === "open" ? (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => copy(s)}>
                          {copied === s.id ? "Copied" : "Copy link"}
                        </Button>
                        <Link href={s.url} target="_blank" className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium text-navy-700 hover:bg-navy-50">
                          Open ↗
                        </Link>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
