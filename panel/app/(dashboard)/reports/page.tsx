"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { METHODS, formatMoney, type Method } from "@/lib/money";
import { Alert, Card, CardHeader, EmptyState, Input, PageHeader, Spinner } from "@/components/ui";
import { ExportButton } from "@/components/export-button";

type Report = {
  from: string;
  to: string;
  totals: { currency: string; attempts: number; payments: number; failed: number; expired: number; volume: number; fees: number; net: number; refunded: number }[];
  by_method: { currency: string; method: string; method_name: string; payments: number; completed: number; volume: number; success_rate: number | null }[];
  by_day: { currency: string; day: string; payments: number; volume: number; net: number }[];
};

type Preset = "7d" | "30d" | "month" | "last_month" | "custom";
const PRESETS: { key: Preset; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "custom", label: "Custom" },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);
function rangeFor(p: Preset): [string, string] {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (n: number) => new Date(today.getTime() - n * 86_400_000);
  if (p === "7d") return [iso(back(6)), iso(today)];
  if (p === "month") return [iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))), iso(today)];
  if (p === "last_month") {
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
    return [iso(first), iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)))];
  }
  return [iso(back(29)), iso(today)];
}

function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`) && out.length < 400; t += 86_400_000) out.push(iso(new Date(t)));
  return out;
}

const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default function ReportsPage() {
  const { mode } = useMode();
  const [preset, setPreset] = useState<Preset>("30d");
  const [custom, setCustom] = useState<[string, string]>(rangeFor("30d"));
  const [report, setReport] = useState<Report | null>(null);
  const [currency, setCurrency] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [from, to] = preset === "custom" ? custom : rangeFor(preset);
  const valid = from <= to;

  useEffect(() => {
    if (!valid) return;
    api<Report>(`/reports?mode=${mode}&from=${from}&to=${to}`)
      .then((r) => {
        setReport(r);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [mode, from, to, valid]);

  const t = report?.totals.find((x) => x.currency === currency) ?? report?.totals[0];
  const days = useMemo(() => daysBetween(from, to), [from, to]);
  const series = useMemo(() => {
    if (!report || !t) return [];
    const by = new Map(report.by_day.filter((d) => d.currency === t.currency).map((d) => [d.day, d]));
    return days.map((day) => ({ day, volume: by.get(day)?.volume ?? 0, payments: by.get(day)?.payments ?? 0 }));
  }, [report, t, days]);
  const max = Math.max(1, ...series.map((d) => d.volume));
  const methods = report && t ? report.by_method.filter((m) => m.currency === t.currency) : [];
  const completed = t ? t.payments + t.failed + t.expired : 0;

  return (
    <>
      <PageHeader
        title="Reports"
        description="How much you sold, what it cost, and which payment methods your customers use. Times are in UTC."
        action={<ExportButton path={`/exports/transactions?mode=${mode}&from=${from}&to=${to}`} label="Export period" onError={setError} />}
      />
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-xl bg-white p-1 ring-1 ring-ink-100">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  if (p.key === "custom") setCustom([from, to]);
                  setPreset(p.key);
                }}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${preset === p.key ? "bg-navy-800 text-white" : "text-ink-600 hover:bg-ink-50"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {preset === "custom" ? (
            <div className="flex items-center gap-2 text-sm">
              <Input aria-label="From" type="date" value={custom[0]} max={custom[1]} onChange={(e) => setCustom([e.target.value, custom[1]])} className="h-9 w-40" />
              <span className="text-ink-400">to</span>
              <Input aria-label="To" type="date" value={custom[1]} min={custom[0]} onChange={(e) => setCustom([custom[0], e.target.value])} className="h-9 w-40" />
            </div>
          ) : null}
          {report && report.totals.length > 1 ? (
            <div className="ml-auto flex gap-1 rounded-lg bg-ink-50 p-0.5 ring-1 ring-ink-100" role="radiogroup" aria-label="Currency">
              {report.totals.map((x) => (
                <button
                  key={x.currency}
                  role="radio"
                  aria-checked={x.currency === t?.currency}
                  onClick={() => setCurrency(x.currency)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${x.currency === t?.currency ? "bg-white text-navy-900 shadow-sm" : "text-ink-500"}`}
                >
                  {x.currency}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {error ? <Alert>{error}</Alert> : null}
        {!valid ? <Alert tone="amber">The start date must be before the end date.</Alert> : null}

        {!report ? (
          <Spinner />
        ) : !t ? (
          <Card>
            <EmptyState title="No payments in this period" body={mode === "test" ? "Send a test payment from Transactions to see a report." : "Pick a longer period, or check back after your first live payment."} />
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi label="Sales" value={formatMoney(t.volume, t.currency)} sub={`${t.payments} successful payment${t.payments === 1 ? "" : "s"}`} strong />
              <Kpi label="You receive" value={formatMoney(t.net, t.currency)} sub={`after ${formatMoney(t.fees, t.currency)} in fees`} />
              <Kpi label="Refunded" value={formatMoney(t.refunded, t.currency)} sub={t.volume ? `${((t.refunded / t.volume) * 100).toFixed(1)}% of sales` : "—"} />
              <Kpi label="Success rate" value={completed ? `${Math.round((t.payments / completed) * 100)}%` : "—"} sub={`${t.failed} failed · ${t.expired} expired`} />
            </div>

            <Card>
              <CardHeader title="Sales by day" description={`${shortDay(from)} – ${shortDay(to)}`} />
              <div className="px-5 py-5 sm:px-6">
                <div className="flex h-48 items-end gap-[3px] border-b border-ink-100" role="img" aria-label={`Daily sales from ${from} to ${to}, total ${formatMoney(t.volume, t.currency)}`}>
                  {series.map((d) => (
                    <div key={d.day} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                      <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-md bg-navy-900 px-2 py-1 text-[11px] whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
                        {shortDay(d.day)} · {formatMoney(d.volume, t.currency)} · {d.payments}
                      </span>
                      <span className="block w-full rounded-t-sm bg-navy-300 group-hover:bg-brand-500" style={{ height: d.volume ? `${Math.max(3, (d.volume / max) * 100)}%` : "1px" }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-ink-400">
                  <span>{shortDay(from)}</span>
                  {days.length > 2 ? <span>{shortDay(days[Math.floor(days.length / 2)])}</span> : null}
                  <span>{shortDay(to)}</span>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Payment methods" description="Where your customers pay from, and how often it works." />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-ink-100 text-left text-xs font-medium text-ink-500">
                      <th className="px-5 py-3">Method</th>
                      <th className="px-3 py-3 text-right">Payments</th>
                      <th className="px-3 py-3 text-right">Sales</th>
                      <th className="px-3 py-3">Share</th>
                      <th className="px-5 py-3 text-right">Success rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {methods.map((m) => {
                      const share = t.volume ? m.volume / t.volume : 0;
                      return (
                        <tr key={m.method}>
                          <td className="px-5 py-3 font-medium text-ink-900">{METHODS[m.method as Method]?.label ?? m.method_name}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{m.payments}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatMoney(m.volume, t.currency)}</td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-ink-100">
                                <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round(share * 100)}%` }} />
                              </div>
                              <span className="text-xs tabular-nums text-ink-500">{Math.round(share * 100)}%</span>
                            </div>
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums">{m.success_rate === null ? "—" : `${Math.round(m.success_rate * 100)}%`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </>
  );
}

function Kpi({ label, value, sub, strong }: { label: string; value: string; sub: string; strong?: boolean }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-xs text-ink-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${strong ? "text-navy-900" : "text-ink-900"}`}>{value}</div>
      <div className="mt-0.5 text-xs text-ink-500">{sub}</div>
    </Card>
  );
}
