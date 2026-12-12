"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { formatMoney, toMinor } from "@/lib/money";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, type Tone } from "@/components/ui";

type PaymentLink = { id: string; url: string; status: "open" | "paid" | "expired"; amount: number; currency: string; description: string | null; reference: string | null; expiresAt: string; paidAt: string | null; createdAt: string; paymentId: string | null };

const STATUS: Record<PaymentLink["status"], { label: string; tone: Tone }> = {
  open: { label: "Waiting for payment", tone: "amber" },
  paid: { label: "Paid", tone: "green" },
  expired: { label: "Closed", tone: "gray" },
};

const DAYS = [1, 3, 7, 14, 30];

const shareText = (l: PaymentLink, business: string) => `${business}: please pay ${formatMoney(l.amount, l.currency)}${l.description ? ` for ${l.description}` : ""} here: ${l.url}`;

export default function PaymentLinksPage() {
  const { mode } = useMode();
  const { me } = useSession();
  const business = me.merchant.tradingName || me.merchant.legalName;
  const allowed = me.merchant.integrations?.includes("payment_links"); // links already made stay listed when it's off
  const [data, setData] = useState<{ data: PaymentLink[]; currencies: string[] } | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [made, setMade] = useState<PaymentLink | null>(null);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => setData(await api(`/payment-links?mode=${mode}`)), [mode]);
  useEffect(() => {
    api<{ data: PaymentLink[]; currencies: string[] }>(`/payment-links?mode=${mode}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [mode]);

  const copy = (l: PaymentLink) => {
    navigator.clipboard.writeText(l.url).catch(() => {});
    setCopied(l.id);
    setTimeout(() => setCopied(""), 1500);
  };

  if (me.user.role === "viewer") return <Alert tone="blue">Viewers can&apos;t create payment links. Ask an owner or admin.</Alert>;

  return (
    <>
      <PageHeader
        title="Payment links"
        description="Ask for a payment without a website: create a link and send it by WhatsApp, SMS or email. Your customer pays on ImaraPay's secure page."
        action={allowed ? <Button onClick={() => setCreating(true)}>New payment link</Button> : null}
      />

      <div className="grid gap-6">
        {!allowed ? <Alert tone="amber">Payment links aren&apos;t one of your integration options, so you can&apos;t make new ones. Links you already made still work until they expire. Contact ImaraPay to add the option.</Alert> : null}
        {error ? <Alert>{error}</Alert> : null}
        <Card>
          {!data ? (
            <Spinner />
          ) : data.data.length === 0 ? (
            <EmptyState title={`No ${mode} payment links yet`} body="Create one for an order, a deposit or an invoice. Each link takes one payment." action={allowed ? <Button onClick={() => setCreating(true)}>New payment link</Button> : undefined} />
          ) : (
            <ul className="divide-y divide-ink-100">
              {data.data.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink-900 tabular-nums">{formatMoney(l.amount, l.currency)}</span>
                      <Badge tone={STATUS[l.status].tone}>{STATUS[l.status].label}</Badge>
                    </span>
                    <span className="block truncate text-sm text-ink-600">
                      {l.description}
                      {l.reference ? <span className="text-ink-400"> · {l.reference}</span> : null}
                    </span>
                    <span className="block text-xs text-ink-400">
                      {l.status === "paid" && l.paidAt ? `Paid ${formatDate(l.paidAt, true)}` : l.status === "open" ? `Open until ${formatDate(l.expiresAt, true)}` : `Closed · made ${formatDate(l.createdAt)}`}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {l.status === "open" ? (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => copy(l)}>
                          {copied === l.id ? "Copied" : "Copy link"}
                        </Button>
                        <a href={`https://wa.me/?text=${encodeURIComponent(shareText(l, business))}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50">
                          WhatsApp
                        </a>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            api(`/payment-links/${l.id}/deactivate`, { method: "POST", body: {} })
                              .then(load)
                              .catch((e) => setError(e.message))
                          }
                        >
                          Deactivate
                        </Button>
                      </>
                    ) : null}
                    {l.paymentId ? (
                      <Link href={`/transactions/${l.paymentId}`} className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium text-navy-700 hover:bg-navy-50">
                        View payment
                      </Link>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <CreateModal
        open={creating}
        mode={mode}
        currencies={data?.currencies ?? []}
        onClose={() => setCreating(false)}
        onCreated={async (l) => {
          setCreating(false);
          setMade(l);
          await load();
        }}
      />

      <Modal open={Boolean(made)} title="Your link is ready" onClose={() => setMade(null)}>
        {made ? (
          <div className="grid gap-4">
            <p className="text-sm text-ink-600">
              Send it to your customer. It asks for <strong className="text-ink-900">{formatMoney(made.amount, made.currency)}</strong> and stays open until {formatDate(made.expiresAt, true)}.
            </p>
            <code className="rounded-xl bg-ink-50 px-3 py-2.5 font-mono text-[13px] break-all text-ink-900 ring-1 ring-ink-200 select-all">{made.url}</code>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => copy(made)}>
                {copied === made.id ? "Copied" : "Copy link"}
              </Button>
              <a href={`https://wa.me/?text=${encodeURIComponent(shareText(made, business))}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
                Share on WhatsApp
              </a>
              <Button onClick={() => setMade(null)}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function CreateModal({ open, mode, currencies, onClose, onCreated }: { open: boolean; mode: "test" | "live"; currencies: string[]; onClose: () => void; onCreated: (l: PaymentLink) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const currency = String(f.get("currency"));
    const amount = toMinor(String(f.get("amount")), currency);
    if (!amount || amount <= 0) return setError("Enter an amount above zero.");
    setBusy(true);
    setError("");
    try {
      onCreated(
        await api<PaymentLink>("/payment-links", {
          method: "POST",
          body: { mode, amount, currency, description: String(f.get("description")).trim(), reference: String(f.get("reference") ?? "").trim() || undefined, expiresInDays: Number(f.get("days")) },
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={`New ${mode} payment link`} onClose={onClose}>
      {currencies.length === 0 ? (
        <Alert tone="amber">No payment method is switched on for {mode} mode yet, so a link can&apos;t take payments. Contact ImaraPay support.</Alert>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          {error ? <Alert>{error}</Alert> : null}
          <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
            <Field label="Amount">{(id) => <Input id={id} name="amount" inputMode="decimal" required placeholder="25.00" autoFocus />}</Field>
            <Field label="Currency">
              {(id) => (
                <Select id={id} name="currency" defaultValue={currencies[0]}>
                  {currencies.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label="What it's for" hint="Your customer sees this on the payment page.">
            {(id) => <Input id={id} name="description" required maxLength={200} placeholder="2 kg of coffee beans" />}
          </Field>
          <Field label="Your reference (optional)" hint="An order or invoice number, to find it later.">
            {(id) => <Input id={id} name="reference" maxLength={100} placeholder="INV-1042" />}
          </Field>
          <Field label="Link stays open for">
            {(id) => (
              <Select id={id} name="days" defaultValue="7">
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? "day" : "days"}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create link
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
