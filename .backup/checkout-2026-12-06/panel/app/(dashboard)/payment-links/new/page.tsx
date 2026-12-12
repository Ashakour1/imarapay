"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { formatMoney, toMinor } from "@/lib/money";
import type { AvailableMethod, CheckoutSession } from "@/lib/checkout";
import { Alert, Button, Field, Input, Select, Spinner } from "@/components/ui";
import { BackLink, FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";

const CURRENCIES = ["USD", "KES", "SOS"];

export default function NewPaymentLinkPage() {
  const { mode } = useMode();
  const { me } = useSession();
  const [currency, setCurrency] = useState("USD");
  const [methods, setMethods] = useState<AvailableMethod[] | null>(null);
  const [offered, setOffered] = useState<string[]>([]);
  const [created, setCreated] = useState<CheckoutSession | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api<{ data: AvailableMethod[] }>(`/providers?mode=${mode}&currency=${currency}`).then((r) => {
      setMethods(r.data);
      setOffered(r.data.map((m) => m.code));
    });
  }, [mode, currency]);

  if (me.user.role === "viewer") return <Alert tone="blue">Viewers can&apos;t create payment links.</Alert>;

  if (created) {
    return (
      <div className="mx-auto max-w-2xl">
        <BackLink href="/payment-links">Payment links</BackLink>
        <div className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
          <div className="grid justify-items-center gap-3 px-6 py-10 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <h1 className="text-xl font-semibold text-ink-900">Your payment link is ready</h1>
            <p className="max-w-md text-sm text-ink-600">
              Send it to your customer. They open it, choose how to pay and approve {formatMoney(created.amount, created.currency)} on their phone.
            </p>
            <div className="mt-2 flex w-full max-w-lg items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 p-2 pl-3">
              <code className="min-w-0 flex-1 truncate text-left font-mono text-[13px] text-ink-900 select-all">{created.url}</code>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(created.url).catch(() => {});
                  setCopied(true);
                }}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <a href={`https://wa.me/?text=${encodeURIComponent(`Pay ${formatMoney(created.amount, created.currency)} for ${created.description}: ${created.url}`)}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
                Share on WhatsApp
              </a>
              <a href={created.url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50">
                Open the page ↗
              </a>
            </div>
            {created.mode === "test" ? <p className="mt-2 text-xs text-amber-700">This is a test link: no real money moves.</p> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <FormPage
      back={{ href: "/payment-links", label: "Payment links" }}
      title="Create a payment link"
      description={`A secure page your customer can pay on. ${mode === "test" ? "You're in test mode, so this link uses the sandbox." : "You're in live mode: real money."}`}
      submitLabel="Create link"
      onSubmit={async (f) => {
        const amount = toMinor(String(f.get("amount") ?? ""), currency);
        if (!amount) throw new Error("Enter an amount, like 25 or 12.50");
        if (!offered.length) throw new Error("Choose at least one way to pay");
        setCreated(
          await api<CheckoutSession>("/payment-links", {
            method: "POST",
            body: {
              mode,
              amount,
              currency,
              description: String(f.get("description") ?? "").trim(),
              reference: String(f.get("reference") ?? "").trim(),
              methods: methods && offered.length === methods.length ? [] : offered,
              expiresInDays: Number(f.get("expiresInDays") ?? 7),
            },
          }),
        );
      }}
    >
      <FormSection title="Payment" description="What the customer pays, and what for. They see this on the page.">
        <FieldRow>
          <Field label="Amount" hint="e.g. 25 or 12.50">
            {(id) => <Input id={id} name="amount" inputMode="decimal" required placeholder="25.00" />}
          </Field>
          <Field label="Currency">
            {(id) => (
              <Select id={id} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </FieldRow>
        <Field label="What it's for">{(id) => <Input id={id} name="description" required minLength={2} maxLength={200} placeholder="Samsung A15 phone, order #1042" />}</Field>
        <Field label="Your reference" hint="Optional. Your own order or invoice number, shown in Transactions.">
          {(id) => <Input id={id} name="reference" maxLength={100} placeholder="INV-1042" />}
        </Field>
      </FormSection>

      <FormSection title="Ways to pay" description="Untick any you don't want to offer on this link.">
        {!methods ? (
          <Spinner />
        ) : methods.length === 0 ? (
          <Alert tone="amber">No payment method takes {currency} in {mode} mode right now. Choose another currency.</Alert>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {methods.map((m) => {
              const on = offered.includes(m.code);
              return (
                <label key={m.code} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 ${on ? "border-navy-600 bg-navy-50/50 ring-1 ring-navy-600" : "border-ink-200"}`}>
                  <input type="checkbox" checked={on} onChange={() => setOffered(on ? offered.filter((x) => x !== m.code) : [...offered, m.code])} className="accent-navy-700" />
                  <span className="grid h-8 w-10 shrink-0 place-items-center rounded-md bg-white ring-1 ring-ink-100">
                    {m.logo ? <Image src={m.logo} alt="" width={56} height={32} className="h-3.5 w-auto max-w-[85%] object-contain" style={{ width: "auto" }} /> : <span className="text-[9px] font-bold text-navy-800">{m.name.slice(0, 4).toUpperCase()}</span>}
                  </span>
                  <span className="text-sm font-medium text-ink-900">{m.name}</span>
                </label>
              );
            })}
          </div>
        )}
      </FormSection>

      <FormSection title="Expires" description="After this, the link stops working.">
        <Field label="Link works for">
          {(id) => (
            <Select id={id} name="expiresInDays" defaultValue="7">
              <option value="1">1 day</option>
              <option value="3">3 days</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
            </Select>
          )}
        </Field>
      </FormSection>
    </FormPage>
  );
}
