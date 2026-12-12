"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { CURRENCIES, formatDate } from "@/lib/format";
import { formatMoney, toMinor } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal, Select, type Tone } from "@/components/ui";
import { Segmented } from "@/components/admin/page-parts";

type Adjustment = { id: string; mode: "test" | "live"; currency: string; amount: number; reason: string; status: "pending_approval" | "applied" | "rejected"; requestedBy: string | null; approvedBy: string | null; createdAt: string };
type Balance = { test: { currency: string; available: number }[]; live: { currency: string; available: number }[]; adjustments: Adjustment[] };

const STATUS: Record<Adjustment["status"], { label: string; tone: Tone }> = {
  pending_approval: { label: "Waiting for approval", tone: "amber" },
  applied: { label: "Applied", tone: "green" },
  rejected: { label: "Rejected", tone: "gray" },
};

/** The business's available balance, and adding to or taking from it with a reason (finance). */
export function BalanceCard({ merchantId }: { merchantId: string }) {
  const [data, setData] = useState<Balance | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(() => adminApi<Balance>(`/merchants/${merchantId}/balance`).then(setData), [merchantId]);
  useEffect(() => {
    adminApi<Balance>(`/merchants/${merchantId}/balance`)
      .then(setData)
      .catch(() => {});
  }, [merchantId]);

  const rows = data ? [...data.live.map((b) => ({ ...b, mode: "live" as const })), ...data.test.map((b) => ({ ...b, mode: "test" as const }))] : [];

  return (
    <Card>
      <CardHeader
        title="Balance"
        description="What the business can still pay out: payments after fees, minus refunds and payouts, plus or minus adjustments."
        action={
          <Button size="sm" variant="secondary" onClick={() => setAdjusting(true)}>
            Adjust balance
          </Button>
        }
      />
      <div className="grid gap-4 px-5 py-4 sm:px-6">
        {notice ? <Alert tone="green">{notice}</Alert> : null}
        {rows.length === 0 ? (
          <p className="text-sm text-ink-500">No balance yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {rows.map((b) => (
              <div key={`${b.mode}${b.currency}`} className="rounded-xl bg-ink-50 px-4 py-3 ring-1 ring-ink-100">
                <p className="text-xs text-ink-500">{b.mode === "live" ? "Live" : "Test"}</p>
                <p className="text-lg font-semibold text-ink-900 tabular-nums">{formatMoney(b.available, b.currency)}</p>
              </div>
            ))}
          </div>
        )}
        {data?.adjustments.length ? (
          <ul className="divide-y divide-ink-100 rounded-xl ring-1 ring-ink-100">
            {data.adjustments.slice(0, 8).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className={`font-semibold tabular-nums ${a.amount > 0 ? "text-brand-700" : "text-ink-900"}`}>{formatMoney(a.amount, a.currency, { sign: true })}</span>
                {a.mode === "test" ? <Badge>Test</Badge> : null}
                <span className="min-w-0 flex-1 truncate text-ink-600">
                  {a.reason} <span className="text-ink-400">· {a.requestedBy}{a.approvedBy ? `, approved by ${a.approvedBy}` : ""} · {formatDate(a.createdAt)}</span>
                </span>
                <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <AdjustModal
        open={adjusting}
        merchantId={merchantId}
        onClose={() => setAdjusting(false)}
        onDone={async (a) => {
          setAdjusting(false);
          setNotice(a.status === "applied" ? "Balance changed." : "It's above the approval limit: it waits in Approvals for a second staff member.");
          await load();
        }}
      />
    </Card>
  );
}

function AdjustModal({ open, merchantId, onClose, onDone }: { open: boolean; merchantId: string; onClose: () => void; onDone: (a: Adjustment) => void }) {
  const [direction, setDirection] = useState<"add" | "take">("add");
  const [mode, setMode] = useState<"live" | "test">("live");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const currency = String(f.get("currency"));
    const minor = toMinor(String(f.get("amount")), currency);
    if (!minor || minor <= 0) return setError("Enter an amount above zero.");
    setBusy(true);
    setError("");
    try {
      onDone(await adminApi<Adjustment>(`/merchants/${merchantId}/adjustments`, { method: "POST", body: { mode, currency, amount: direction === "add" ? minor : -minor, reason: String(f.get("reason")).trim() } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Adjust balance" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <p className="text-sm text-ink-600">For corrections: a fee charged twice, a goodwill credit, money recovered. It shows in the business&apos;s balance history as &ldquo;Adjustment by ImaraPay&rdquo;.</p>
        <div className="flex flex-wrap gap-3">
          <Segmented label="Direction" value={direction} onChange={setDirection} options={[{ value: "add", label: "Add money" }, { value: "take", label: "Take money" }]} />
          <Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: "live", label: "Live" }, { value: "test", label: "Test" }]} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
          <Field label="Amount">{(id) => <Input id={id} name="amount" inputMode="decimal" required placeholder="25.00" />}</Field>
          <Field label="Currency">
            {(id) => (
              <Select id={id} name="currency" defaultValue="USD">
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Reason" hint="Kept in the audit log and shown to the approver.">
          {(id) => <Input id={id} name="reason" required minLength={3} maxLength={300} placeholder="Fee charged twice on 12 Dec" />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {direction === "add" ? "Add money" : "Take money"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
