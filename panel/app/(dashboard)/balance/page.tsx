"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { WALLETS, canManage, formatDate } from "@/lib/format";
import { DECIMALS, formatMoney, toMinor } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Spinner, type Tone } from "@/components/ui";
import { ExportButton } from "@/components/export-button";

type BalanceData = {
  mode: "test" | "live";
  balances: { currency: string; balance: number }[];
  ledger: { id: number; kind: "payment" | "refund" | "payout" | "adjustment"; reference_id: string; description: string; currency: string; amount: number; created_at: string }[];
  payouts: Payout[];
};

type Payout = { id: string; currency: string; amount: number; account: string; status: "requested" | "paid" | "rejected"; reference: string | null; note: string | null; created_at: string };
type Account = { currency: string; isDefault: boolean; accountName: string; bankName: string | null; walletProvider: string | null; accountLast4: string; verifiedAt: string | null };

const PAYOUT_STATUS: Record<Payout["status"], { label: string; tone: Tone }> = {
  requested: { label: "Requested", tone: "amber" },
  paid: { label: "Paid", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
};

const LEDGER_TITLE = { payment: "Payment received, after fee", refund: "Refund", payout: "Payout", adjustment: "Adjustment by ImaraPay" };

export default function BalancePage() {
  const { mode } = useMode();
  const { me } = useSession();
  const manager = canManage(me.user.role);
  const [data, setData] = useState<BalanceData | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [asking, setAsking] = useState<{ currency: string; balance: number } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      Promise.all([api<BalanceData>(`/balance?mode=${mode}`), api<{ data: Account[] }>("/payout-accounts")])
        .then(([b, a]) => {
          setData(b);
          setAccounts(a.data);
        })
        .catch((e) => setError(e.message)),
    [mode],
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="Balance"
        description="Money ImaraPay holds for you, after fees, refunds and payouts. Ask for a payout to send it to your bank or wallet."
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
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="text-xs text-ink-400">Available to pay out</p>
                    {manager ? (
                      <Button size="sm" variant="secondary" disabled={b.balance <= 0} onClick={() => setAsking(b)}>
                        Request payout
                      </Button>
                    ) : null}
                  </div>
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
                      <span className="block font-medium text-ink-900">{LEDGER_TITLE[l.kind] ?? l.kind}</span>
                      <span className="block truncate text-xs text-ink-500">
                        {l.kind !== "payment" ? l.description : (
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

          {data.payouts.length ? (
            <Card>
              <CardHeader title="Payouts" description="Money you asked for. ImaraPay sends it to your payout account and marks it paid." />
              <ul className="divide-y divide-ink-100">
                {data.payouts.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm sm:px-6">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink-900">{p.account}</span>
                      <span className="block text-xs text-ink-500">
                        Requested {formatDate(p.created_at, true)}
                        {p.reference ? ` · Ref ${p.reference}` : ""}
                        {p.status === "rejected" && p.note ? ` · ${p.note}` : ""}
                      </span>
                    </span>
                    <Badge tone={PAYOUT_STATUS[p.status].tone}>{PAYOUT_STATUS[p.status].label}</Badge>
                    <span className={`w-28 text-right font-semibold tabular-nums ${p.status === "rejected" ? "text-ink-400 line-through" : "text-ink-900"}`}>{formatMoney(p.amount, p.currency)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}

      {asking ? (
        <RequestPayout
          mode={mode}
          {...asking}
          account={accounts.find((a) => a.currency === asking.currency && a.isDefault)}
          onClose={() => setAsking(null)}
          onDone={() => {
            setAsking(null);
            load();
          }}
        />
      ) : null}
    </>
  );
}

function RequestPayout({ mode, currency, balance, account, onClose, onDone }: { mode: string; currency: string; balance: number; account?: Account; onClose: () => void; onDone: () => void }) {
  const decimals = DECIMALS[currency] ?? 2;
  const [amount, setAmount] = useState((balance / 10 ** decimals).toFixed(decimals));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const minor = toMinor(amount, currency);
  const blocked = !account ? "no-account" : mode === "live" && !account.verifiedAt ? "unverified" : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!minor) return setError("Enter an amount above zero.");
    if (minor > balance) return setError(`You can pay out up to ${formatMoney(balance, currency)}.`);
    setSaving(true);
    setError("");
    try {
      await api("/payouts", { method: "POST", body: { mode, currency, amount: minor } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal open title={`Request a ${currency} payout`} onClose={onClose}>
      {blocked ? (
        <div className="grid gap-4">
          <Alert tone="amber">
            {blocked === "no-account" ? `Add a ${currency} payout account before you ask for a payout.` : `Your ${currency} payout account is waiting for ImaraPay to verify it. You can ask for live payouts once it's verified.`}
          </Alert>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            {blocked === "no-account" ? <Link href="/payout-accounts" className="inline-flex h-10 items-center rounded-lg bg-navy-800 px-4 text-sm font-medium text-white hover:bg-navy-900">Add payout account</Link> : null}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Amount" hint={`Available: ${formatMoney(balance, currency)}`}>
            {(id) => <Input id={id} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />}
          </Field>
          <div className="rounded-lg bg-ink-50 px-4 py-3 text-sm">
            <p className="text-xs text-ink-500">Sent to</p>
            <p className="font-medium text-ink-900">
              {account!.bankName ?? WALLETS[account!.walletProvider ?? ""] ?? "Account"} ••{account!.accountLast4} · {account!.accountName}
            </p>
          </div>
          {mode === "test" ? <p className="text-xs text-amber-700">Test mode: no money moves. Use it to try the flow.</p> : null}
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={saving}>Request {minor ? formatMoney(minor, currency) : "payout"}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
