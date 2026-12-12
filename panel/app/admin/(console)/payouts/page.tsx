"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Spinner, type Tone } from "@/components/ui";

type Status = "requested" | "paid" | "rejected";
type Payout = {
  id: string;
  mode: "test" | "live";
  currency: string;
  amount: number;
  account: string;
  account_number: string | null;
  account_verified: boolean;
  status: Status;
  reference: string | null;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  merchant: { id: string; name: string };
};

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  requested: { label: "Waiting", tone: "amber" },
  paid: { label: "Paid", tone: "green" },
  rejected: { label: "Rejected", tone: "red" },
};
const tabs: { key: Status | ""; label: string }[] = [
  { key: "requested", label: "Waiting" },
  { key: "paid", label: "Paid" },
  { key: "rejected", label: "Rejected" },
  { key: "", label: "All" },
];

export default function PayoutsPage() {
  const { me, refreshStats } = useAdmin();
  const [tab, setTab] = useState<Status | "">("requested");
  const [rows, setRows] = useState<Payout[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<Status, number>>>({});
  const [acting, setActing] = useState<{ payout: Payout; action: "paid" | "reject" } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      adminApi<{ data: Payout[]; counts: Partial<Record<Status, number>> }>(`/payouts${tab ? `?status=${tab}` : ""}`)
        .then((r) => {
          setRows(r.data);
          setCounts(r.counts);
        })
        .catch((e) => setError(e.message)),
    [tab],
  );

  useEffect(() => {
    load();
  }, [load]);

  if (!can(me.role, "finance")) return <Alert>Only finance can see payouts.</Alert>;

  return (
    <>
      <PageHeader title="Payouts" description="Businesses asking for money from their balance. Send it to the account shown, then mark it paid with the transfer reference." />
      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap gap-1 self-start rounded-xl bg-white p-1 ring-1 ring-ink-100">
          {tabs.map((t) => (
            <button
              key={t.key || "all"}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === t.key ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"}`}
            >
              {t.label}
              {t.key && counts[t.key] ? <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === t.key ? "bg-white/20" : "bg-ink-100"}`}>{counts[t.key]}</span> : null}
            </button>
          ))}
        </div>

        <Card>
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState title={tab === "requested" ? "Nothing waiting" : "No payouts here"} body="When a business asks for a payout, it shows up here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-ink-100 text-left text-xs font-medium text-ink-500">
                    <th className="px-5 py-3">Business</th>
                    <th className="px-3 py-3">Send to</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-5 py-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {rows.map((p) => (
                    <tr key={p.id} className="align-top">
                      <td className="px-5 py-3">
                        <Link href={`/admin/merchants/${p.merchant.id}`} className="font-medium text-ink-900 hover:underline">
                          {p.merchant.name}
                        </Link>
                        <div className="text-xs text-ink-500">
                          {formatDate(p.created_at, true)} {p.mode === "test" ? <span className="text-amber-700">· test</span> : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-ink-900">{p.account}</div>
                        <div className="font-mono text-xs text-ink-600">{p.account_number ?? "Account deleted"}</div>
                        {!p.account_verified && p.account_number ? <div className="text-xs text-red-700">Account not verified</div> : null}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatMoney(p.amount, p.currency)}</td>
                      <td className="px-3 py-3">
                        <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                        {p.reviewed_by ? (
                          <div className="mt-1 text-xs text-ink-500">
                            {p.reviewed_by} · {p.reference ?? p.note}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {p.status === "requested" ? (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="danger" onClick={() => setActing({ payout: p, action: "reject" })}>
                              Reject
                            </Button>
                            <Button size="sm" onClick={() => setActing({ payout: p, action: "paid" })}>
                              Mark paid
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {acting ? (
        <Review
          {...acting}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null);
            load();
            refreshStats();
          }}
        />
      ) : null}
    </>
  );
}

function Review({ payout, action, onClose, onDone }: { payout: Payout; action: "paid" | "reject"; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const paying = action === "paid";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminApi(`/payouts/${payout.id}/${action}`, { method: "POST", body: paying ? { reference: text } : { reason: text } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal open title={paying ? "Mark payout paid" : "Reject payout"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="text-sm text-ink-700">
          {formatMoney(payout.amount, payout.currency)} to {payout.merchant.name} · {payout.account}
        </p>
        <Field label={paying ? "Transfer reference" : "Reason"} hint={paying ? "The reference from the bank or wallet transfer." : "The business sees this. The money goes back to their balance."}>
          {(id) => <Input id={id} value={text} onChange={(e) => setText(e.target.value)} autoFocus />}
        </Field>
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={paying ? "primary" : "danger"} loading={saving}>
            {paying ? "Mark paid" : "Reject payout"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
