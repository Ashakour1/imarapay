"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { formatMoney, type Transaction } from "@/lib/money";
import { TransactionTable } from "./payments";

type Stat = {
  currency: string;
  todayVolume: number;
  todayCount: number;
  volume30d: number;
  successRate30d: number | null;
  daily: { day: string; volume: number; count: number }[];
};

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short" });

/** Sales numbers + 7-day chart + latest payments. Renders nothing until there's data in this mode. */
export function SalesSummary() {
  const { mode } = useMode();
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [currency, setCurrency] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<{ data: Stat[] }>(`/stats?mode=${mode}`), api<{ data: Transaction[] }>(`/transactions?mode=${mode}&limit=5`)])
      .then(([s, t]) => {
        setStats(s.data);
        setRecent(t.data);
      })
      .catch(() => setStats([]));
  }, [mode]);

  if (!stats || stats.length === 0) return null;
  const s = stats.find((x) => x.currency === currency) ?? stats[0];
  const max = Math.max(1, ...s.daily.map((d) => d.volume));
  const week = s.daily.reduce((sum, d) => sum + d.volume, 0);

  return (
    <section aria-labelledby="sales" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="sales" className="text-sm font-semibold text-ink-900">
          Sales {mode === "test" ? <span className="font-normal text-amber-700">(test data)</span> : null}
        </h2>
        {stats.length > 1 ? (
          <div className="flex gap-1 rounded-lg bg-ink-50 p-0.5 ring-1 ring-ink-100" role="radiogroup" aria-label="Currency">
            {stats.map((x) => (
              <button
                key={x.currency}
                role="radio"
                aria-checked={x.currency === s.currency}
                onClick={() => setCurrency(x.currency)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${x.currency === s.currency ? "bg-white text-navy-900 shadow-sm" : "text-ink-500"}`}
              >
                {x.currency}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 rounded-2xl border border-ink-100 bg-white p-5 sm:p-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:content-start lg:gap-5">
          <div>
            <dt className="text-xs text-ink-500">Today</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight text-navy-900 tabular-nums">{formatMoney(s.todayVolume, s.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Payments today</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight text-navy-900 tabular-nums">{s.todayCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Success rate, 30 days</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight text-navy-900 tabular-nums">
              {s.successRate30d === null ? "—" : `${Math.round(s.successRate30d * 100)}%`}
            </dd>
          </div>
        </dl>

        <figure className="min-w-0">
          <figcaption className="mb-3 flex items-baseline justify-between text-xs text-ink-500">
            <span>Last 7 days</span>
            <span className="font-semibold text-ink-900 tabular-nums">{formatMoney(week, s.currency)}</span>
          </figcaption>
          <div className="flex h-36 items-end gap-2 border-b border-ink-100" role="img" aria-label={`Daily sales for the last 7 days, total ${formatMoney(week, s.currency)}`}>
            {s.daily.map((d, i) => {
              const today = i === s.daily.length - 1;
              return (
                <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end">
                  <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-md bg-navy-900 px-2 py-1 text-[11px] whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
                    {formatMoney(d.volume, s.currency)} · {d.count} payment{d.count === 1 ? "" : "s"}
                  </span>
                  <span
                    className={`block w-full rounded-t-md ${today ? "bg-brand-500" : "bg-navy-200 group-hover:bg-navy-300"}`}
                    style={{ height: d.volume ? `${Math.max(4, (d.volume / max) * 100)}%` : "2px" }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            {s.daily.map((d, i) => (
              <span key={d.day} className={`flex-1 text-center text-[11px] ${i === s.daily.length - 1 ? "font-semibold text-ink-900" : "text-ink-400"}`}>
                {i === s.daily.length - 1 ? "Today" : dayLabel(d.day)}
              </span>
            ))}
          </div>
        </figure>
      </div>

      {recent.length ? (
        <div className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3.5 sm:px-6">
            <h3 className="text-sm font-semibold text-ink-900">Latest payments</h3>
            <Link href="/transactions" className="text-sm font-medium text-navy-700 hover:text-navy-900">
              View all
            </Link>
          </div>
          <TransactionTable rows={recent} hrefBase="/transactions" />
        </div>
      ) : null}
    </section>
  );
}
