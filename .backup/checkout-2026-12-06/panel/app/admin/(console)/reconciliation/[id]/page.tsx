"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { DECIMALS, formatMoney, toMinor } from "@/lib/money";
import { STATES, STATE_ORDER, formatDay, runResult, type ReconItem, type ReconRun, type ReconState } from "@/lib/recon";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, Spinner } from "@/components/ui";
import { BackLink, TextArea } from "@/components/admin/page-parts";
import { ConfirmDialog } from "@/components/admin/confirm";

type Data = { run: ReconRun; items: ReconItem[] };

/** Money typed by staff → smallest unit. Unlike toMinor, "0" is allowed. */
const parseMoney = (raw: string, currency: string): number | null => (/^\s*0*(\.0*)?\s*$/.test(raw) && raw.trim() !== "" ? 0 : toMinor(raw, currency));
const toInput = (minor: number | null, currency: string) => (minor === null ? "" : (minor / 10 ** (DECIMALS[currency] ?? 2)).toFixed(DECIMALS[currency] ?? 2));
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export default function ReconRunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<ReconState | "">("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<ReconItem[] | null>(null);
  const [closing, setClosing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const path = `/reconciliation/${id}`;
  const load = useCallback(async () => {
    const d = await adminApi<Data>(path);
    setData(d);
    setSelected((s) => new Set([...s].filter((x) => d.items.some((i) => i.id === x && i.state === "unchecked"))));
  }, [path]);

  useEffect(() => {
    adminApi<Data>(path)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [path]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const items = useMemo(() => (data?.items ?? []).filter((i) => !filter || i.state === filter), [data, filter]);

  if (!can(me.role, "finance")) return <Alert tone="blue">Reconciliation is for finance and super admins.</Alert>;
  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;

  const { run } = data;
  const open = run.status === "open";
  const checked = run.payments - run.counts.unchecked;
  const pct = run.payments ? Math.round((checked / run.payments) * 100) : 100;
  const result = runResult(run);
  const superAdmin = me.role === "super_admin";
  const selectable = open ? items : [];
  const allSelected = selectable.length > 0 && selectable.every((i) => selected.has(i.id));

  async function act(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    setError("");
    try {
      await fn();
      await load();
      if (done) setNotice(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const mark = (ids: string[], state: ReconState, extra: { operatorAmount?: number; note?: string } = {}) =>
    adminApi(`${path}/items`, { method: "POST", body: { ids, state, ...extra } });

  const toggle = (rowId: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(rowId)) n.delete(rowId);
      else n.add(rowId);
      return n;
    });

  return (
    <>
      <BackLink href="/admin/reconciliation">Reconciliation</BackLink>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-ink-900">
            {run.provider_name} · {formatDay(run.day)}
            <span className="rounded bg-ink-100 px-1.5 text-xs font-semibold text-ink-600">{run.currency}</span>
            {run.mode === "test" ? <Badge tone="amber">Test</Badge> : null}
            <Badge tone={result.tone}>{result.label}</Badge>
          </h1>
          <p className="text-sm text-ink-500">
            Started by {run.created_by_name ?? "staff"} {formatDate(run.created_at, true)}
            {run.closed_at ? ` · closed by ${run.closed_by_name ?? "staff"} ${formatDate(run.closed_at, true)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {open ? (
            <>
              <Button size="sm" variant="secondary" loading={busy === "refresh"} onClick={() => act("refresh", () => adminApi(`${path}/refresh`, { method: "POST" }), "Checked for new payments.")}>
                Check for new payments
              </Button>
              <Button size="sm" onClick={() => setClosing(true)}>
                Close and sign off
              </Button>
            </>
          ) : superAdmin ? (
            <Button size="sm" variant="secondary" loading={busy === "reopen"} onClick={() => act("reopen", () => adminApi(`${path}/reopen`, { method: "POST" }), "Reopened.")}>
              Reopen
            </Button>
          ) : null}
          {superAdmin ? (
            <Button size="sm" variant="danger" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3">
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="green">{notice}</Alert> : null}
        {!open && run.note ? (
          <Alert tone="blue">
            <span className="font-medium">Sign-off note:</span> {run.note}
          </Alert>
        ) : null}

        <Balance run={run} open={open} onSaved={load} onError={setError} />

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
            <div className="flex flex-wrap gap-1">
              {[{ key: "" as const, label: "All", n: run.payments }, ...STATE_ORDER.map((s) => ({ key: s, label: STATES[s].label, n: run.counts[s] }))].map((c) => (
                <button
                  key={c.key || "all"}
                  type="button"
                  aria-pressed={filter === c.key}
                  onClick={() => setFilter(c.key)}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors ${filter === c.key ? "bg-navy-800 text-white ring-navy-800" : "bg-white text-ink-600 ring-ink-200 hover:text-ink-900"}`}
                >
                  {c.label}
                  <span className={`tabular-nums ${filter === c.key ? "text-white/70" : "text-ink-400"}`}>{c.n}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-ink-500">
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-ink-100">
                <div className={`h-full rounded-full ${pct === 100 ? "bg-brand-500" : "bg-navy-500"}`} style={{ width: `${pct}%` }} />
              </div>
              <span className="tabular-nums">
                {checked} of {run.payments} checked
              </span>
            </div>
          </div>

          {open && selected.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-b border-navy-100 bg-navy-50/60 px-4 py-2 text-sm">
              <span className="font-medium text-navy-900">{selected.size} selected</span>
              <Button size="sm" loading={busy === "bulk"} onClick={() => act("bulk", () => mark([...selected], "confirmed"), `${selected.size} payment${selected.size === 1 ? "" : "s"} confirmed.`).then(() => setSelected(new Set()))}>
                Confirm selected
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setProblem(data.items.filter((i) => selected.has(i.id)))}>
                Report a problem
              </Button>
              <button type="button" className="ml-auto text-xs font-medium text-ink-500 hover:text-ink-900" onClick={() => setSelected(new Set())}>
                Clear
              </button>
            </div>
          ) : null}

          {items.length === 0 ? (
            <EmptyState
              title={run.payments === 0 ? "No payments that day" : "Nothing here"}
              body={run.payments === 0 ? "We have no successful payments for this gateway and day. Enter the operator's total (usually 0) and close." : "Nothing in this group. Pick another filter."}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                  <tr>
                    {open ? (
                      <th className="w-10 py-2 pl-4">
                        <input
                          type="checkbox"
                          aria-label="Select all"
                          checked={allSelected}
                          onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((i) => i.id)))}
                          className="accent-navy-700"
                        />
                      </th>
                    ) : null}
                    <th className="px-3 py-2 font-medium">Time (UTC)</th>
                    <th className="px-3 py-2 font-medium">Operator ref</th>
                    <th className="px-3 py-2 text-right font-medium">Amount</th>
                    <th className="px-3 py-2 font-medium">Business</th>
                    <th className="px-3 py-2 font-medium">Customer</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    {open ? <th className="px-4 py-2 text-right font-medium">Check</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {items.map((i) => (
                    <tr key={i.id} className={`transition-colors ${selected.has(i.id) ? "bg-navy-50/50" : "hover:bg-ink-50/70"}`}>
                      {open ? (
                        <td className="py-2 pl-4">
                          <input type="checkbox" aria-label={`Select ${i.provider_ref ?? i.transaction_id}`} checked={selected.has(i.id)} onChange={() => toggle(i.id)} className="accent-navy-700" />
                        </td>
                      ) : null}
                      <td className="px-3 py-2 whitespace-nowrap text-ink-600 tabular-nums">{time(i.succeeded_at)}</td>
                      <td className="px-3 py-2">
                        <span className="font-mono text-[13px] text-ink-900">{i.provider_ref ?? "—"}</span>
                        <Link href={`/admin/transactions/${i.transaction_id}`} className="block font-mono text-[11px] text-ink-400 hover:text-navy-700 hover:underline">
                          {i.transaction_id.slice(0, 16)}…
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-ink-900 tabular-nums">
                        {formatMoney(i.amount, i.currency)}
                        {i.state === "amount_differs" && i.operator_amount !== null ? <span className="block text-[11px] font-medium text-amber-700">Operator: {formatMoney(i.operator_amount, i.currency)}</span> : null}
                      </td>
                      <td className="max-w-44 truncate px-3 py-2 text-ink-800">
                        <Link href={`/admin/merchants/${i.merchant_id}`} className="hover:text-navy-700 hover:underline">
                          {i.merchant_name}
                        </Link>
                      </td>
                      <td className="px-3 py-2 font-mono text-[12px] whitespace-nowrap text-ink-600">{i.customer_phone ?? "—"}</td>
                      <td className="px-3 py-2">
                        <Badge tone={STATES[i.state].tone}>{STATES[i.state].label}</Badge>
                        {i.note ? <span className="mt-0.5 block max-w-56 truncate text-[11px] text-ink-500" title={i.note}>{i.note}</span> : null}
                        {i.checked_by_name && i.state !== "unchecked" ? <span className="block text-[11px] text-ink-400">{i.checked_by_name}</span> : null}
                      </td>
                      {open ? (
                        <td className="px-4 py-2">
                          <div className="flex justify-end gap-1">
                            {i.state === "unchecked" ? (
                              <>
                                <Button size="sm" variant="secondary" loading={busy === i.id} onClick={() => act(i.id, () => mark([i.id], "confirmed"))}>
                                  ✓ Confirm
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setProblem([i])}>
                                  Problem
                                </Button>
                              </>
                            ) : (
                              <Button size="sm" variant="ghost" loading={busy === i.id} onClick={() => act(i.id, () => mark([i.id], "unchecked"))}>
                                Undo
                              </Button>
                            )}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {problem ? (
        <ProblemModal
          items={problem}
          currency={run.currency}
          onClose={() => setProblem(null)}
          onSave={async (state, extra) => {
            await mark(
              problem.map((p) => p.id),
              state,
              extra,
            );
            setProblem(null);
            setSelected(new Set());
            await load();
            setNotice("Problem recorded.");
          }}
        />
      ) : null}

      {closing ? (
        <CloseModal
          run={run}
          onClose={() => setClosing(false)}
          onConfirm={async (note) => {
            await adminApi(`${path}/close`, { method: "POST", body: note ? { note } : {} });
            setClosing(false);
            await load();
            setNotice("Closed and signed off.");
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleting}
        title="Delete this reconciliation?"
        confirmLabel="Delete"
        danger
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await adminApi(path, { method: "DELETE" });
          router.replace("/admin/reconciliation");
        }}
      >
        Every tick and note in it is removed. Payments aren&apos;t touched. You can start the same day again afterwards.
      </ConfirmDialog>
    </>
  );
}

/** ImaraPay's total next to the operator's (typed in by staff), and the difference. */
function Balance({ run, open, onSaved, onError }: { run: ReconRun; open: boolean; onSaved: () => Promise<void>; onError: (m: string) => void }) {
  const [total, setTotal] = useState(toInput(run.operator_total, run.currency));
  const [count, setCount] = useState(run.operator_count === null ? "" : String(run.operator_count));
  const [saving, setSaving] = useState(false);
  const dirty = total !== toInput(run.operator_total, run.currency) || count !== (run.operator_count === null ? "" : String(run.operator_count));

  async function save(e: FormEvent) {
    e.preventDefault();
    const operatorTotal = total.trim() === "" ? null : parseMoney(total, run.currency);
    if (total.trim() !== "" && operatorTotal === null) return onError(`Enter the operator's total in ${run.currency}, like 1250.00`);
    const operatorCount = count.trim() === "" ? null : Number(count);
    if (operatorCount !== null && !(Number.isInteger(operatorCount) && operatorCount >= 0)) return onError("Enter the number of payments as a whole number");
    setSaving(true);
    try {
      await adminApi(`/reconciliation/${run.id}`, { method: "PATCH", body: { operatorTotal, operatorCount } });
      await onSaved();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const diffTone = run.difference === null ? "text-ink-400" : run.difference === 0 ? "text-brand-700" : "text-red-700";
  return (
    <form onSubmit={save} className="grid gap-2 lg:grid-cols-3">
      <div className="rounded-xl border border-ink-100 bg-white px-4 py-3">
        <p className="text-xs text-ink-500">ImaraPay recorded</p>
        <p className="mt-0.5 text-xl font-semibold tracking-tight text-ink-900 tabular-nums">{formatMoney(run.our_total, run.currency)}</p>
        <p className="text-xs text-ink-500 tabular-nums">
          {run.payments} successful payment{run.payments === 1 ? "" : "s"}
        </p>
      </div>
      <div className="rounded-xl border border-ink-100 bg-white px-4 py-3">
        <p className="text-xs text-ink-500">Operator shows</p>
        {open ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <div className="relative w-36">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-semibold text-ink-400">{run.currency}</span>
              <Input aria-label="Operator total" inputMode="decimal" placeholder="0.00" value={total} onChange={(e) => setTotal(e.target.value)} className="h-9 pl-11 tabular-nums" />
            </div>
            <Input aria-label="Operator payment count" inputMode="numeric" placeholder="Count" value={count} onChange={(e) => setCount(e.target.value)} className="h-9 w-20 tabular-nums" />
            <Button size="sm" type="submit" variant={dirty ? "primary" : "secondary"} loading={saving} disabled={!dirty}>
              Save
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-0.5 text-xl font-semibold tracking-tight text-ink-900 tabular-nums">{run.operator_total === null ? "—" : formatMoney(run.operator_total, run.currency)}</p>
            <p className="text-xs text-ink-500 tabular-nums">{run.operator_count === null ? "Count not entered" : `${run.operator_count} payments`}</p>
          </>
        )}
        {open ? <p className="mt-1 text-[11px] text-ink-400">From the operator&apos;s portal or statement for this day.</p> : null}
      </div>
      <div className="rounded-xl border border-ink-100 bg-white px-4 py-3">
        <p className="text-xs text-ink-500">Difference (operator − ImaraPay)</p>
        <p className={`mt-0.5 text-xl font-semibold tracking-tight tabular-nums ${diffTone}`}>
          {run.difference === null ? "Enter the operator's total" : run.difference === 0 ? "Balanced" : formatMoney(run.difference, run.currency, { sign: true })}
        </p>
        <p className="text-xs text-ink-500 tabular-nums">
          {run.count_difference === null || run.count_difference === 0 ? "Payment counts match" : `${run.count_difference > 0 ? "+" : ""}${run.count_difference} payments`}
          {run.counts.missing + run.counts.amount_differs ? ` · ${run.counts.missing + run.counts.amount_differs} problem${run.counts.missing + run.counts.amount_differs === 1 ? "" : "s"}` : ""}
        </p>
      </div>
    </form>
  );
}

function ProblemModal({
  items,
  currency,
  onClose,
  onSave,
}: {
  items: ReconItem[];
  currency: string;
  onClose: () => void;
  onSave: (state: ReconState, extra: { operatorAmount?: number; note: string }) => Promise<void>;
}) {
  const [state, setState] = useState<"missing" | "amount_differs">("missing");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const one = items.length === 1;

  async function submit(e: FormEvent) {
    e.preventDefault();
    let operatorAmount: number | undefined;
    if (state === "amount_differs") {
      const v = parseMoney(amount, currency);
      if (v === null) return setError(`Enter the amount the operator shows, in ${currency}`);
      operatorAmount = v;
    }
    if (note.trim().length < 3) return setError("Say what you found, so the team can follow up");
    setBusy(true);
    setError("");
    try {
      await onSave(state, { operatorAmount, note: note.trim() });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open title={one ? "Report a problem with this payment" : `Report a problem with ${items.length} payments`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        {one ? (
          <p className="text-sm text-ink-600">
            <span className="font-mono">{items[0].provider_ref ?? items[0].transaction_id}</span> · {formatMoney(items[0].amount, items[0].currency)} · {items[0].merchant_name}
          </p>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {(["missing", "amount_differs"] as const).map((s) => (
            <label
              key={s}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 ${state === s ? "border-navy-600 bg-navy-50/50 ring-1 ring-navy-600" : "border-ink-200 hover:border-ink-300"} ${s === "amount_differs" && !one ? "pointer-events-none opacity-50" : ""}`}
            >
              <input type="radio" name="state" checked={state === s} disabled={s === "amount_differs" && !one} onChange={() => setState(s)} className="mt-0.5 accent-navy-700" />
              <span>
                <span className="block text-sm font-semibold text-ink-900">{STATES[s].label}</span>
                <span className="block text-xs text-ink-500">{s === "amount_differs" && !one ? "Pick one payment at a time" : STATES[s].hint}</span>
              </span>
            </label>
          ))}
        </div>
        {state === "amount_differs" ? (
          <Field label={`Amount the operator shows (${currency})`}>{(fid) => <Input id={fid} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoFocus />}</Field>
        ) : null}
        <Field label="What did you find?" hint="Kept with the payment and in the audit log.">
          {(fid) => <TextArea id={fid} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Not in the operator's portal; raised ticket #1234 with them" />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CloseModal({ run, onClose, onConfirm }: { run: ReconRun; onClose: () => void; onConfirm: (note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const problems = run.counts.missing + run.counts.amount_differs;
  const off = (run.difference ?? 0) !== 0 || (run.count_difference ?? 0) !== 0;
  const blockers = [
    run.counts.unchecked ? `${run.counts.unchecked} payment${run.counts.unchecked === 1 ? " is" : "s are"} still unchecked.` : null,
    run.operator_total === null ? "The operator's total isn't entered yet." : null,
  ].filter(Boolean) as string[];
  const needsNote = problems > 0 || off;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (needsNote && note.trim().length < 3) return setError("Explain the differences before closing.");
    setBusy(true);
    setError("");
    try {
      await onConfirm(note.trim());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open title="Close and sign off" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        {blockers.length ? (
          <Alert tone="amber">
            <p className="font-medium">Not ready yet</p>
            <ul className="mt-1 list-disc pl-5">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Alert>
        ) : (
          <>
            <dl className="divide-y divide-ink-100 rounded-xl border border-ink-100 text-sm">
              {[
                ["Payments checked", `${run.payments}`],
                ["Confirmed", `${run.counts.confirmed}`],
                ["Problems", `${problems}`],
                ["Difference", run.difference === 0 ? "Balanced" : formatMoney(run.difference ?? 0, run.currency, { sign: true })],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between px-3 py-2">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="font-medium text-ink-900 tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <Field label={needsNote ? "Explain the differences" : "Note (optional)"} hint="Kept on the reconciliation and in the audit log.">
              {(fid) => <TextArea id={fid} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={needsNote ? "e.g. Operator short-paid one payment; raised with them on 6 Dec" : ""} />}
            </Field>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {blockers.length ? "Back" : "Cancel"}
          </Button>
          {blockers.length ? null : (
            <Button type="submit" loading={busy}>
              Close and sign off
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
