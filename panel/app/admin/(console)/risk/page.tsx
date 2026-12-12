"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { adminApi } from "@/lib/api";
import { formatDate, timeAgo } from "@/lib/format";
import { STATUS, formatMoney, methodInfo, type TxnStatus } from "@/lib/money";
import { FLAGS } from "@/lib/risk";
import { Alert, Badge, Card, EmptyState } from "@/components/ui";
import { MiniStat, Segmented } from "@/components/admin/page-parts";
import { initials } from "@/components/dashboard-shell";

type Flagged = {
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: TxnStatus;
  customer_phone: string;
  risk_flags: string[];
  created_at: string;
  merchant_id: string;
  merchant_name: string;
};
type LimitUse = {
  merchant_id: string;
  merchant_name: string;
  currency: string;
  max_daily_volume: number | null;
  max_daily_count: number | null;
  volume: number;
  count: number;
  usage: number;
};

const PERIODS = [
  { value: 1, label: "24h" },
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
];

const usageTone = (pct: number) => (pct >= 90 ? { bar: "bg-red-500", text: "text-red-700" } : pct >= 70 ? { bar: "bg-amber-500", text: "text-amber-700" } : { bar: "bg-brand-500", text: "text-ink-700" });

function Bar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
      <div className={`h-full rounded-full ${usageTone(pct).bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-ink-100" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3">
          <span className="h-7 w-7 rounded-md bg-ink-100" />
          <span className="grid flex-1 gap-1.5">
            <span className="h-3 w-36 rounded bg-ink-100" />
            <span className="h-2.5 w-52 rounded bg-ink-100/70" />
          </span>
        </div>
      ))}
    </div>
  );
}

function CardTop({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
        {sub ? <p className="text-xs text-ink-500">{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

export default function RiskPage() {
  const [mode, setMode] = useState<"live" | "test">("live");
  const [days, setDays] = useState(7);
  const [flag, setFlag] = useState("");
  const [data, setData] = useState<{ flagged: Flagged[]; limits: LimitUse[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    adminApi<{ flagged: Flagged[]; limits: LimitUse[] }>(`/risk?mode=${mode}&days=${days}`)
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
  }, [mode, days]);

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    setLoading(true);
    set(v);
  };

  const flagCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of data?.flagged ?? []) for (const f of t.risk_flags) c[f] = (c[f] ?? 0) + 1;
    return c;
  }, [data]);

  const flagged = useMemo(() => (data?.flagged ?? []).filter((t) => !flag || t.risk_flags.includes(flag)), [data, flag]);
  const limits = useMemo(() => [...(data?.limits ?? [])].sort((a, b) => b.usage - a.usage), [data]);
  const businessesFlagged = useMemo(() => new Set((data?.flagged ?? []).map((t) => t.merchant_id)).size, [data]);
  const nearLimit = limits.filter((l) => l.usage >= 0.7 && l.usage < 1).length;
  const atLimit = limits.filter((l) => l.usage >= 1).length;
  const periodLabel = days === 1 ? "last 24 hours" : `last ${days} days`;
  const show = data && !loading;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink-900">Risk</h1>
          <p className="text-sm text-ink-500">Payments that look unusual, and businesses close to the limits you set. Flags only warn; limits block payments.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Mode"
            value={mode}
            onChange={change(setMode)}
            options={[
              { value: "live", label: "Live" },
              { value: "test", label: "Test" },
            ]}
          />
          <Segmented label="Period" value={days} onChange={change(setDays)} options={PERIODS} />
        </div>
      </div>

      <div className="grid gap-3">
        {error ? <Alert>{error}</Alert> : null}
        {mode === "test" ? <Alert tone="amber">Showing test mode. No real money moved in these payments.</Alert> : null}

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <MiniStat label="Flagged payments" value={show ? data.flagged.length : undefined} hint={periodLabel} tone={show && data.flagged.length ? "amber" : undefined} />
          <MiniStat label="Businesses flagged" value={show ? businessesFlagged : undefined} hint="With at least one flag" />
          <MiniStat label="Near daily limit" value={show ? nearLimit : undefined} hint="70% or more used today" tone={nearLimit ? "amber" : undefined} />
          <MiniStat label="At daily limit" value={show ? atLimit : undefined} hint="New payments are blocked" tone={atLimit ? "red" : undefined} />
        </div>

        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="overflow-hidden">
            <CardTop title="Flagged payments" sub={show ? `${flagged.length} of ${data.flagged.length} in the ${periodLabel}` : undefined}>
              <div className="flex flex-wrap gap-1">
                {[{ key: "", label: "All", n: data?.flagged.length }, ...Object.entries(FLAGS).map(([k, f]) => ({ key: k, label: f.label, n: flagCounts[k] ?? 0, hint: f.hint }))].map((c) => (
                  <button
                    key={c.key || "all"}
                    type="button"
                    title={"hint" in c ? c.hint : undefined}
                    aria-pressed={flag === c.key}
                    onClick={() => setFlag(c.key)}
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors ${flag === c.key ? "bg-navy-800 text-white ring-navy-800" : "bg-white text-ink-600 ring-ink-200 hover:text-ink-900"}`}
                  >
                    {c.label}
                    {show ? <span className={`tabular-nums ${flag === c.key ? "text-white/70" : "text-ink-400"}`}>{c.n}</span> : null}
                  </button>
                ))}
              </div>
            </CardTop>

            {!show ? (
              <Skeleton />
            ) : flagged.length === 0 ? (
              <EmptyState
                title={flag ? "None with this flag" : "Nothing flagged"}
                body={flag ? "Pick another flag, or widen the period." : `No unusual payments in the ${periodLabel}. They show up here when they happen.`}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Amount</th>
                      <th className="px-3 py-2 font-medium">Business</th>
                      <th className="px-3 py-2 font-medium">Customer</th>
                      <th className="px-3 py-2 font-medium">Why it was flagged</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {flagged.map((t) => (
                      <tr key={t.id} className="transition-colors hover:bg-ink-50/70">
                        <td className="px-4 py-2">
                          <Link href={`/admin/transactions/${t.id}`} className="block font-semibold text-ink-900 tabular-nums hover:text-navy-700 hover:underline">
                            {formatMoney(t.amount, t.currency)}
                          </Link>
                          <span className="block text-xs text-ink-500">{methodInfo(t.method).label}</span>
                        </td>
                        <td className="px-3 py-2">
                          <Link href={`/admin/merchants/${t.merchant_id}`} className="group flex max-w-48 items-center gap-2">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-ink-100 text-[10px] font-semibold text-ink-700">{initials(t.merchant_name)}</span>
                            <span className="truncate font-medium text-ink-900 group-hover:text-navy-700 group-hover:underline">{t.merchant_name}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-2 font-mono text-[13px] whitespace-nowrap text-ink-700">{t.customer_phone}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {t.risk_flags.map((f) => (
                              <span key={f} title={FLAGS[f]?.hint}>
                                <Badge tone="amber">{FLAGS[f]?.label ?? f}</Badge>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                        </td>
                        <td className="px-4 py-2 text-right whitespace-nowrap text-ink-600 tabular-nums" title={formatDate(t.created_at, true)}>
                          {timeAgo(t.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardTop title="Daily limits in use" sub="Today, UTC. Highest first." />
            {!show ? (
              <Skeleton rows={4} />
            ) : limits.length === 0 ? (
              <EmptyState title="No daily limits set" body="Open a merchant and add a limit under Limits to cap what it can take in a day." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {limits.map((l) => {
                  const pct = Math.round(l.usage * 100);
                  const volPct = l.max_daily_volume ? Math.round((l.volume / l.max_daily_volume) * 100) : null;
                  const cntPct = l.max_daily_count ? Math.round((l.count / l.max_daily_count) * 100) : null;
                  return (
                    <li key={`${l.merchant_id}-${l.currency}`} className="grid gap-1.5 px-4 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/admin/merchants/${l.merchant_id}?tab=limits`} className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink-900 hover:text-navy-700 hover:underline">
                          <span className="truncate">{l.merchant_name}</span>
                          <span className="shrink-0 rounded bg-ink-100 px-1 text-[10px] font-semibold text-ink-600">{l.currency}</span>
                        </Link>
                        {pct >= 100 ? <Badge tone="red">Blocked</Badge> : <span className={`text-sm font-semibold tabular-nums ${usageTone(pct).text}`}>{pct}%</span>}
                      </div>
                      {volPct !== null ? (
                        <div className="flex items-center gap-2 text-[11px] text-ink-500">
                          <span className="w-12 shrink-0">Volume</span>
                          <Bar pct={volPct} />
                          <span className="shrink-0 tabular-nums">
                            {formatMoney(l.volume, l.currency)} / {formatMoney(l.max_daily_volume!, l.currency)}
                          </span>
                        </div>
                      ) : null}
                      {cntPct !== null ? (
                        <div className="flex items-center gap-2 text-[11px] text-ink-500">
                          <span className="w-12 shrink-0">Count</span>
                          <Bar pct={cntPct} />
                          <span className="shrink-0 tabular-nums">
                            {l.count} / {l.max_daily_count}
                          </span>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
