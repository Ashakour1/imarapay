"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import type { GatewayRow } from "@/lib/gateways";
import { formatMoney } from "@/lib/money";
import { formatDay, runResult, type ReconRun, type ReconTodo } from "@/lib/recon";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, Select } from "@/components/ui";
import { MiniStat, Segmented } from "@/components/admin/page-parts";

type Mode = "live" | "test";
type Show = "all" | "open" | "closed";

const yesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-ink-100" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 px-4 py-3">
          <span className="h-3 w-24 rounded bg-ink-100" />
          <span className="h-3 w-32 rounded bg-ink-100" />
          <span className="ml-auto h-3 w-20 rounded bg-ink-100" />
        </div>
      ))}
    </div>
  );
}

function Diff({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <span className="text-ink-400">Not entered</span>;
  if (value === 0) return <span className="font-medium text-brand-700">{formatMoney(0, currency)}</span>;
  return <span className="font-semibold text-red-700">{formatMoney(value, currency, { sign: true })}</span>;
}

export default function ReconciliationPage() {
  const router = useRouter();
  const { me } = useAdmin();
  const [mode, setMode] = useState<Mode>("live");
  const [show, setShow] = useState<Show>("all");
  const [data, setData] = useState<{ data: ReconRun[]; todo: ReconTodo[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [gateways, setGateways] = useState<GatewayRow[]>([]);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [startingKey, setStartingKey] = useState("");

  const allowed = can(me.role, "finance");

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    adminApi<{ data: ReconRun[]; todo: ReconTodo[] }>(`/reconciliation?mode=${mode}`)
      .then((r) => {
        if (!live) return;
        setData(r);
        setError("");
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [mode, allowed]);

  useEffect(() => {
    if (!allowed) return;
    adminApi<{ data: GatewayRow[] }>("/gateways")
      .then((r) => setGateways(r.data))
      .catch(() => {});
  }, [allowed]);

  const runs = useMemo(() => (data?.data ?? []).filter((r) => show === "all" || r.status === show), [data, show]);

  if (!allowed) return <Alert tone="blue">Reconciliation is for finance and super admins.</Alert>;

  const all = data?.data ?? [];
  const open = all.filter((r) => r.status === "open");
  const toCheck = open.reduce((n, r) => n + r.counts.unchecked, 0);
  const withDiffs = all.filter((r) => r.counts.missing + r.counts.amount_differs > 0 || (r.difference ?? 0) !== 0).length;
  const show_ = data && !loading;

  async function start(body: { provider: string; currency: string; day: string }) {
    const r = await adminApi<{ id: string }>("/reconciliation", { method: "POST", body: { ...body, mode } });
    router.push(`/admin/reconciliation/${r.id}`);
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink-900">Reconciliation</h1>
          <p className="text-sm text-ink-500">Check each day&apos;s payments against the operator&apos;s portal or statement, one by one, then sign the day off.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Mode"
            value={mode}
            onChange={(v) => {
              setLoading(true);
              setMode(v);
            }}
            options={[
              { value: "live", label: "Live" },
              { value: "test", label: "Test" },
            ]}
          />
          <Button size="sm" onClick={() => setStarting(true)}>
            Start reconciliation
          </Button>
        </div>
      </div>

      <div className="grid gap-3">
        {error ? <Alert>{error}</Alert> : null}

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <MiniStat label="Days to start" value={show_ ? data.todo.length : undefined} hint="Last 30 days, with payments" tone={show_ && data.todo.length ? "amber" : undefined} />
          <MiniStat label="Open" value={show_ ? open.length : undefined} hint="Being checked" />
          <MiniStat label="Payments to check" value={show_ ? toCheck : undefined} hint="In open reconciliations" />
          <MiniStat label="With differences" value={show_ ? withDiffs : undefined} hint="Missing, wrong amount or total off" tone={withDiffs ? "red" : undefined} />
        </div>

        {show_ && data.todo.length ? (
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 px-4 py-2.5">
              <h2 className="text-sm font-semibold text-ink-900">Needs reconciling</h2>
              <p className="text-xs text-ink-500">Days with successful payments that nobody has started checking yet.</p>
            </div>
            <ul className="divide-y divide-ink-100">
              {data.todo.map((t) => {
                const key = `${t.provider_code}:${t.currency}:${t.day}`;
                return (
                  <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
                    <span className="w-28 text-sm font-medium text-ink-900 tabular-nums">{formatDay(t.day)}</span>
                    <span className="flex min-w-40 flex-1 items-center gap-2 text-sm text-ink-800">
                      {t.provider_name}
                      <span className="rounded bg-ink-100 px-1 text-[10px] font-semibold text-ink-600">{t.currency}</span>
                    </span>
                    <span className="text-sm text-ink-600 tabular-nums">
                      {t.payments} payment{t.payments === 1 ? "" : "s"} · {formatMoney(t.total, t.currency)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={startingKey === key}
                      onClick={async () => {
                        setStartingKey(key);
                        try {
                          await start({ provider: t.provider_code, currency: t.currency, day: t.day });
                        } catch (e) {
                          setError((e as Error).message);
                          setStartingKey("");
                        }
                      }}
                    >
                      Start
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
            <h2 className="text-sm font-semibold text-ink-900">Reconciliations</h2>
            <Segmented
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: "All" },
                { value: "open", label: "Open" },
                { value: "closed", label: "Closed" },
              ]}
            />
          </div>
          {!show_ ? (
            <Skeleton />
          ) : runs.length === 0 ? (
            <EmptyState
              title={show === "all" ? "No reconciliations yet" : `No ${show} reconciliations`}
              body="Pick a gateway and a day. You'll see every successful payment for that day to tick off against the operator."
              action={
                show === "all" ? (
                  <Button size="sm" onClick={() => setStarting(true)}>
                    Start reconciliation
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">Day</th>
                    <th className="px-3 py-2 font-medium">Gateway</th>
                    <th className="px-3 py-2 font-medium">Checked</th>
                    <th className="px-3 py-2 text-right font-medium">ImaraPay</th>
                    <th className="px-3 py-2 text-right font-medium">Operator</th>
                    <th className="px-3 py-2 text-right font-medium">Difference</th>
                    <th className="px-4 py-2 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {runs.map((r) => {
                    const checked = r.payments - r.counts.unchecked;
                    const pct = r.payments ? Math.round((checked / r.payments) * 100) : 100;
                    const result = runResult(r);
                    return (
                      <tr key={r.id} className="cursor-pointer transition-colors hover:bg-ink-50/70" onClick={() => router.push(`/admin/reconciliation/${r.id}`)}>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <Link href={`/admin/reconciliation/${r.id}`} className="font-medium text-ink-900 hover:text-navy-700 hover:underline" onClick={(e) => e.stopPropagation()}>
                            {formatDay(r.day)}
                          </Link>
                        </td>
                        <td className="px-3 py-2">
                          <span className="flex items-center gap-2 text-ink-800">
                            {r.provider_name}
                            <span className="rounded bg-ink-100 px-1 text-[10px] font-semibold text-ink-600">{r.currency}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink-100">
                              <div className={`h-full rounded-full ${pct === 100 ? "bg-brand-500" : "bg-navy-500"}`} style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs text-ink-600 tabular-nums">
                              {checked}/{r.payments}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right text-ink-800 tabular-nums">{formatMoney(r.our_total, r.currency)}</td>
                        <td className="px-3 py-2 text-right text-ink-800 tabular-nums">{r.operator_total === null ? <span className="text-ink-400">—</span> : formatMoney(r.operator_total, r.currency)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          <Diff value={r.difference} currency={r.currency} />
                        </td>
                        <td className="px-4 py-2">
                          <Badge tone={result.tone}>{result.label}</Badge>
                          <span className="block text-[11px] text-ink-400">{r.status === "closed" ? `Closed by ${r.closed_by_name ?? "staff"}` : `Started by ${r.created_by_name ?? "staff"}`}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <StartModal open={starting} mode={mode} gateways={gateways} onClose={() => setStarting(false)} onStart={start} />
    </>
  );
}

function StartModal({
  open,
  mode,
  gateways,
  onClose,
  onStart,
}: {
  open: boolean;
  mode: Mode;
  gateways: GatewayRow[];
  onClose: () => void;
  onStart: (b: { provider: string; currency: string; day: string }) => Promise<void>;
}) {
  const [provider, setProvider] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const gw = gateways.find((g) => g.code === provider) ?? gateways[0];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await onStart({ provider: String(f.get("provider")), currency: String(f.get("currency")), day: String(f.get("day")) });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Start reconciliation" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <p className="text-sm text-ink-600">
          You&apos;ll get every successful {mode === "test" ? "test " : ""}payment for that gateway and day (UTC) to tick off against the operator. If one already exists, it opens instead.
        </p>
        {gateways.length === 0 ? (
          <Alert tone="amber">No gateways yet. Add one under Gateways first.</Alert>
        ) : (
          <>
            <Field label="Gateway">
              {(id) => (
                <Select id={id} name="provider" required value={gw?.code ?? ""} onChange={(e) => setProvider(e.target.value)}>
                  {gateways.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Currency">
                {(id) => (
                  <Select id={id} name="currency" required key={gw?.code}>
                    {(gw?.currencies ?? []).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Day (UTC)">{(id) => <Input id={id} name="day" type="date" required defaultValue={yesterday()} max={new Date().toISOString().slice(0, 10)} />}</Field>
            </div>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!gateways.length}>
            Start
          </Button>
        </div>
      </form>
    </Modal>
  );
}
