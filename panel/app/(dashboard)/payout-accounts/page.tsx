"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CURRENCIES, WALLETS, canManage } from "@/lib/format";
import type { PayoutAccount } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner } from "@/components/ui";

export default function PayoutAccountsPage() {
  const { me, refresh } = useSession();
  const manager = canManage(me.user.role);
  const [accounts, setAccounts] = useState<PayoutAccount[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => setAccounts((await api<{ data: PayoutAccount[] }>("/payout-accounts")).data), []);
  useEffect(() => {
    api<{ data: PayoutAccount[] }>("/payout-accounts")
      .then((r) => setAccounts(r.data))
      .catch((e) => setError(e.message));
  }, []);

  async function act(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Payout accounts"
        description="Where ImaraPay sends your money after each settlement. You need one default account per currency."
        action={manager ? <Button onClick={() => setAdding(true)}>Add account</Button> : null}
      />

      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        <Card>
          <CardHeader title="Accounts" />
          {!accounts ? (
            <Spinner />
          ) : accounts.length === 0 ? (
            <EmptyState
              title="No payout accounts yet"
              body="Add the bank account or mobile wallet where you want to receive your money. It must be in your business's name."
              action={manager ? <Button onClick={() => setAdding(true)}>Add account</Button> : undefined}
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {accounts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-50 text-ink-600 ring-1 ring-ink-100">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      {a.type === "bank" ? (
                        <path d="M3 10h18M5 10V8l7-4 7 4v2M6 10v8M10 10v8M14 10v8M18 10v8M3 20h18" />
                      ) : (
                        <>
                          <rect x="7" y="3" width="10" height="18" rx="2.5" />
                          <path d="M11 18h2" />
                        </>
                      )}
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink-900">
                        {a.type === "bank" ? a.bankName : WALLETS[a.walletProvider ?? ""] ?? a.walletProvider}
                      </span>
                      <Badge>{a.currency}</Badge>
                      {a.isDefault ? <Badge tone="green">Default</Badge> : null}
                      {a.verifiedAt ? null : <Badge tone="amber">Not verified</Badge>}
                    </span>
                    <span className="block truncate text-sm text-ink-500">
                      {a.accountName} · <span className="font-mono">•••• {a.accountLast4}</span>
                    </span>
                  </span>
                  {manager ? (
                    <span className="flex gap-2">
                      {!a.isDefault ? (
                        <Button variant="secondary" size="sm" onClick={() => act(() => api(`/payout-accounts/${a.id}/default`, { method: "POST" }))}>
                          Make default
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="sm" onClick={() => act(() => api(`/payout-accounts/${a.id}`, { method: "DELETE" }))}>
                        Remove
                      </Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <p className="text-sm text-ink-500">Account numbers are encrypted. We confirm the account name matches your business before the first payout.</p>
      </div>

      <AddAccountModal
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={async () => {
          setAdding(false);
          await Promise.all([load(), refresh()]);
        }}
      />
    </>
  );
}

function AddAccountModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [type, setType] = useState<"mobile_wallet" | "bank">("mobile_wallet");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    try {
      await api("/payout-accounts", {
        method: "POST",
        body: {
          type,
          currency: f.currency,
          accountName: f.accountName,
          accountNumber: f.accountNumber,
          isDefault: f.isDefault === "on",
          ...(type === "bank" ? { bankName: f.bankName } : { walletProvider: f.walletProvider }),
        },
      });
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Add payout account" onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1" role="radiogroup" aria-label="Account type">
          {(
            [
              ["mobile_wallet", "Mobile wallet"],
              ["bank", "Bank account"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={type === value}
              onClick={() => setType(value)}
              className={`rounded-lg py-2 text-sm font-medium transition-colors ${type === value ? "bg-white text-ink-900 shadow-sm" : "text-ink-600"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {type === "mobile_wallet" ? (
            <Field label="Wallet">
              {(id) => (
                <Select id={id} name="walletProvider" defaultValue="evc_plus">
                  {Object.entries(WALLETS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : (
            <Field label="Bank name">{(id) => <Input id={id} name="bankName" required placeholder="e.g. Premier Bank" />}</Field>
          )}
          <Field label="Currency">
            {(id) => (
              <Select id={id} name="currency" defaultValue="USD">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Account name" hint="Must match your registered business name.">
          {(id) => <Input id={id} name="accountName" required minLength={2} />}
        </Field>
        <Field label={type === "bank" ? "Account number" : "Wallet phone number"} hint={type === "bank" ? undefined : "Include the country code, e.g. 252 61 234 5678."}>
          {(id) => <Input id={id} name="accountNumber" inputMode="numeric" required pattern="[0-9+ ]{6,34}" />}
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" name="isDefault" className="accent-brand-600" />
          Make this the default for its currency
        </label>
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
