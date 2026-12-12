"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { DECIMALS, formatMoney } from "@/lib/money";
import { Alert, Card, EmptyState } from "@/components/ui";
import { MiniStat, Segmented } from "@/components/admin/page-parts";
import { initials } from "@/components/dashboard-shell";

type Money = { payments: number; volume: number; fees: number; cost: number; profit: number };
type GatewayRow = Money & { code: string; name: string; operator: string; currency: string; refunded: number; margin: number | null };
type MerchantRow = Money & { id: string; name: string; currency: string; margin: number | null };
type Day = Money & { day: string; currency: string };
type Report = { since: string; until: string; data: GatewayRow[]; merchants: MerchantRow[]; daily: Day[] };
type Mode = "live" | "test";

const PERIODS = [
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
  { value: 365, label: "12m" },
];

const ZERO: Money = { payments: 0, volume: 0, fees: 0, cost: 0, profit: 0 };
const add = (a: Money, b: Money): Money => ({ payments: a.payments + b.payments, volume: a.volume + b.volume, fees: a.fees + b.fees, cost: a.cost + b.cost, profit: a.profit + b.profit });
const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Axis money: $1.2K, KES 30K… (minor units in, compact major units out). */
function compactMoney(minor: number, currency: string) {
  const major = minor / 10 ** (DECIMALS[currency] ?? 2);
  const num = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Math.abs(major));
  return `${major < 0 ? "−" : ""}${currency === "USD" ? "$" : ""}${num}${currency === "USD" ? "" : ` ${currency}`}`;
}

/** A clean round top for the axis: 1, 2 or 5 × 10ⁿ. */
function niceCeil(v: number) {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * p).find((x) => x >= v)!;
}

/** Daily profit columns: one series, hover a day for the breakdown, or switch to a table. */
function DailyProfit({ days, currency }: { days: Day[]; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const H = 180;
  const maxV = niceCeil(Math.max(0, ...days.map((d) => d.profit)));
  const minV = -niceCeil(Math.max(0, ...days.map((d) => -d.profit)));
  const span = maxV - minV || 1;
  const zeroY = (maxV / span) * H;
  const ticks = minV < 0 ? [maxV, 0, minV] : [maxV, maxV / 2, 0];
  const labelEvery = Math.max(1, Math.ceil(days.length / 7));
  const h = hover === null ? null : days[hover];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold text-ink-900">Daily profit</h2>
          <p className="text-xs text-ink-500">Fees minus operator cost, per UTC day, in {currency}.</p>
        </div>
        <Segmented
          label="View"
          value={table ? "table" : "chart"}
          onChange={(v) => setTable(v === "table")}
          options={[
            { value: "chart", label: "Chart" },
            { value: "table", label: "Table" },
          ]}
        />
      </div>

      {table ? (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="sticky top-0 border-b border-ink-100 bg-ink-50 text-xs text-ink-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Day</th>
                <th className="px-3 py-2 font-medium">Payments</th>
                <th className="px-3 py-2 font-medium">Fees</th>
                <th className="px-3 py-2 font-medium">Operator cost</th>
                <th className="px-4 py-2 font-medium">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="px-4 py-1.5 text-left text-ink-800">{dayLabel(d.day)}</td>
                  <td className="px-3 py-1.5 text-ink-600">{d.payments}</td>
                  <td className="px-3 py-1.5 text-ink-600">{formatMoney(d.fees, currency)}</td>
                  <td className="px-3 py-1.5 text-ink-600">−{formatMoney(d.cost, currency)}</td>
                  <td className="px-4 py-1.5 font-medium text-ink-900">{formatMoney(d.profit, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative px-4 pt-4 pb-2">
          <div className="flex gap-2">
            {/* y-axis */}
            <div className="relative w-14 shrink-0 text-right text-[11px] text-ink-500 tabular-nums" style={{ height: H }}>
              {ticks.map((t) => (
                <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: ((maxV - t) / span) * H }}>
                  {compactMoney(t, currency)}
                </span>
              ))}
            </div>
            {/* plot */}
            <div className="relative min-w-0 flex-1" style={{ height: H }} onMouseLeave={() => setHover(null)}>
              {ticks.map((t) => (
                <div key={t} className={`absolute inset-x-0 h-px ${t === 0 ? "bg-ink-300" : "bg-ink-100"}`} style={{ top: ((maxV - t) / span) * H }} />
              ))}
              <div className="absolute inset-0 flex">
                {days.map((d, i) => {
                  const hPx = (Math.abs(d.profit) / span) * H;
                  const up = d.profit >= 0;
                  return (
                    <div
                      key={d.day}
                      className="relative flex flex-1 justify-center"
                      onMouseEnter={() => setHover(i)}
                      onFocus={() => setHover(i)}
                      tabIndex={0}
                      aria-label={`${dayLabel(d.day)}: profit ${formatMoney(d.profit, currency)}, ${d.payments} payments`}
                    >
                      {hover === i ? <div className="absolute inset-y-0 w-full max-w-8 rounded bg-ink-100/70" /> : null}
                      {d.profit !== 0 ? (
                        <div
                          className={`absolute w-[calc(100%-2px)] max-w-6 ${up ? "rounded-t bg-navy-500" : "rounded-b bg-red-500"}`}
                          style={up ? { bottom: H - zeroY, height: Math.max(2, hPx) } : { top: zeroY, height: Math.max(2, hPx) }}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {h ? (
                <div
                  className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg border border-ink-100 bg-white p-2.5 text-xs shadow-lg shadow-ink-950/10"
                  style={hover! / days.length > 0.6 ? { right: `${(1 - (hover! + 0.5) / days.length) * 100}%`, marginRight: 12 } : { left: `${((hover! + 0.5) / days.length) * 100}%`, marginLeft: 12 }}
                >
                  <p className="mb-1 font-semibold text-ink-900">{dayLabel(h.day)}</p>
                  {[
                    ["Payments", String(h.payments)],
                    ["Fees", formatMoney(h.fees, currency)],
                    ["Operator cost", `−${formatMoney(h.cost, currency)}`],
                  ].map(([k, v]) => (
                    <p key={k} className="flex justify-between gap-2 text-ink-600">
                      <span>{k}</span>
                      <span className="tabular-nums">{v}</span>
                    </p>
                  ))}
                  <p className="mt-1 flex justify-between gap-2 border-t border-ink-100 pt-1 font-semibold text-ink-900">
                    <span>Profit</span>
                    <span className="tabular-nums">{formatMoney(h.profit, currency)}</span>
                  </p>
                </div>
              ) : null}
            </div>
          </div>
          {/* x-axis */}
          <div className="mt-1.5 ml-16 flex text-[11px] text-ink-500">
            {days.map((d, i) => (
              <span key={d.day} className="flex-1 text-center whitespace-nowrap">
                {i % labelEvery === 0 || i === days.length - 1 ? dayLabel(d.day) : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function RevenuePage() {
  const { me } = useAdmin();
  const [mode, setMode] = useState<Mode>("live");
  const [days, setDays] = useState(30);
  const [currency, setCurrency] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const allowed = can(me.role, "finance");

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    adminApi<Report>(`/revenue?mode=${mode}&days=${days}`)
      .then((r) => {
        if (!live) return;
        setReport(r);
        setError("");
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [mode, days, allowed]);

  // Currencies, busiest (by fees) first. Money in different currencies is never added together.
  const currencies = useMemo(() => {
    const fees = new Map<string, number>();
    for (const r of report?.data ?? []) fees.set(r.currency, (fees.get(r.currency) ?? 0) + r.fees);
    return [...fees.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [report]);
  const cur = currencies.includes(currency) ? currency : (currencies[0] ?? "USD");

  const gateways = useMemo(() => (report?.data ?? []).filter((r) => r.currency === cur), [report, cur]);
  const merchants = useMemo(() => (report?.merchants ?? []).filter((r) => r.currency === cur), [report, cur]);
  const total = useMemo(() => gateways.reduce(add, ZERO), [gateways]);
  const daily = useMemo(() => {
    if (!report) return [];
    const by = new Map(report.daily.filter((d) => d.currency === cur).map((d) => [d.day, d]));
    const out: Day[] = [];
    for (let t = new Date(`${report.since}T00:00:00Z`).getTime(); t <= new Date(`${report.until}T00:00:00Z`).getTime(); t += 86_400_000) {
      const day = new Date(t).toISOString().slice(0, 10);
      out.push(by.get(day) ?? { day, currency: cur, ...ZERO });
    }
    return out;
  }, [report, cur]);

  if (!allowed) return <Alert tone="blue">Revenue is visible to finance and super admins.</Alert>;

  const show = report && !loading;
  const empty = show && report.data.length === 0;
  const margin = total.fees ? total.profit / total.fees : null;
  const reload = <T,>(set: (v: T) => void) => (v: T) => {
    setLoading(true);
    set(v);
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink-900">Revenue</h1>
          <p className="text-sm text-ink-500">What businesses paid ImaraPay in fees, minus what each operator charged us. Successful payments only.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {currencies.length > 1 ? <Segmented label="Currency" value={cur} onChange={setCurrency} options={currencies.map((c) => ({ value: c, label: c }))} /> : null}
          <Segmented
            label="Mode"
            value={mode}
            onChange={reload(setMode)}
            options={[
              { value: "live", label: "Live" },
              { value: "test", label: "Test" },
            ]}
          />
          <Segmented label="Period" value={days} onChange={reload(setDays)} options={PERIODS} />
        </div>
      </div>

      <div className="grid gap-3">
        {error ? <Alert>{error}</Alert> : null}
        {mode === "test" ? <Alert tone="amber">Test mode: sandbox payments, no real money.</Alert> : null}

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <MiniStat label="Profit" value={show ? formatMoney(total.profit, cur) : undefined} hint={show ? `${pct(margin)} margin` : undefined} tone={show && total.profit < 0 ? "red" : undefined} />
          <MiniStat label="Fees earned" value={show ? formatMoney(total.fees, cur) : undefined} hint="Paid by businesses" />
          <MiniStat label="Operator cost" value={show ? formatMoney(total.cost, cur) : undefined} hint="Charged by operators" />
          <MiniStat label="Volume" value={show ? formatMoney(total.volume, cur) : undefined} hint={show ? `${total.payments.toLocaleString()} payments` : undefined} />
        </div>

        {empty ? (
          <Card>
            <EmptyState title="No revenue in this period" body={mode === "live" ? "No successful live payments yet. Switch to Test to see sandbox numbers." : "No successful test payments in this period."} />
          </Card>
        ) : show ? (
          <>
            <DailyProfit days={daily} currency={cur} />

            <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Card className="overflow-hidden">
                <div className="border-b border-ink-100 px-4 py-2.5">
                  <h2 className="text-sm font-semibold text-ink-900">By gateway</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-right text-sm tabular-nums">
                    <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium">Gateway</th>
                        <th className="px-3 py-2 font-medium">Payments</th>
                        <th className="px-3 py-2 font-medium">Volume</th>
                        <th className="px-3 py-2 font-medium">Fees</th>
                        <th className="px-3 py-2 font-medium">Operator cost</th>
                        <th className="px-3 py-2 font-medium">Profit</th>
                        <th className="px-4 py-2 font-medium">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100">
                      {gateways.map((r) => (
                        <tr key={r.code} className="hover:bg-ink-50/70">
                          <td className="px-4 py-2 text-left">
                            <Link href={`/admin/gateways/${r.code}`} className="font-medium text-ink-900 hover:text-navy-700 hover:underline">
                              {r.name}
                            </Link>
                            <span className="block text-xs text-ink-500">{r.operator}</span>
                          </td>
                          <td className="px-3 py-2 text-ink-700">{r.payments.toLocaleString()}</td>
                          <td className="px-3 py-2 text-ink-700">{formatMoney(r.volume, cur)}</td>
                          <td className="px-3 py-2 text-ink-700">{formatMoney(r.fees, cur)}</td>
                          <td className="px-3 py-2 text-ink-700">−{formatMoney(r.cost, cur)}</td>
                          <td className={`px-3 py-2 font-semibold ${r.profit >= 0 ? "text-ink-900" : "text-red-700"}`}>{formatMoney(r.profit, cur)}</td>
                          <td className="px-4 py-2 text-ink-700">{pct(r.margin)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-ink-200 bg-ink-50/60 font-semibold text-ink-900">
                      <tr>
                        <td className="px-4 py-2 text-left">Total</td>
                        <td className="px-3 py-2">{total.payments.toLocaleString()}</td>
                        <td className="px-3 py-2">{formatMoney(total.volume, cur)}</td>
                        <td className="px-3 py-2">{formatMoney(total.fees, cur)}</td>
                        <td className="px-3 py-2">−{formatMoney(total.cost, cur)}</td>
                        <td className={`px-3 py-2 ${total.profit >= 0 ? "" : "text-red-700"}`}>{formatMoney(total.profit, cur)}</td>
                        <td className="px-4 py-2">{pct(margin)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-ink-100 px-4 py-2.5">
                  <h2 className="text-sm font-semibold text-ink-900">Top businesses by fees</h2>
                </div>
                {merchants.length === 0 ? (
                  <EmptyState title="No businesses yet" body="Businesses appear here once they take payments in this currency." />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {merchants.map((m) => {
                      const share = total.fees ? m.fees / total.fees : 0;
                      return (
                        <li key={m.id} className="grid gap-1 px-4 py-2">
                          <div className="flex items-center justify-between gap-3">
                            <Link href={`/admin/merchants/${m.id}`} className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink-900 hover:text-navy-700 hover:underline">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-ink-100 text-[10px] font-semibold text-ink-700">{initials(m.name)}</span>
                              <span className="truncate">{m.name}</span>
                            </Link>
                            <span className="text-sm font-semibold text-ink-900 tabular-nums">{formatMoney(m.fees, cur)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-ink-500">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                              <div className="h-full rounded-full bg-navy-500" style={{ width: `${Math.max(2, share * 100)}%` }} />
                            </div>
                            <span className="w-28 shrink-0 text-right tabular-nums">
                              {Math.round(share * 100)}% · {m.payments.toLocaleString()} payments
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>
            <p className="text-xs text-ink-500">Refunds don&apos;t reduce fees: ImaraPay keeps its fee on refunded payments. Days are in UTC.</p>
          </>
        ) : (
          <Card>
            <div className="h-64 animate-pulse bg-ink-50/60" aria-label="Loading" />
          </Card>
        )}
      </div>
    </>
  );
}
