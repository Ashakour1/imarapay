"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { adminApi } from "@/lib/api";
import { describeAction, useAdmin, type AdminMerchantRow, type AuditRow } from "@/lib/admin";
import { COUNTRIES, formatDate, timeAgo } from "@/lib/format";
import { DECIMALS, formatMoney } from "@/lib/money";
import { Alert, Card, CardHeader, EmptyState, Spinner } from "@/components/ui";
import { Segmented } from "@/components/admin/page-parts";
import { MerchantTable } from "@/components/admin/merchant-table";
import { MethodMark } from "@/components/payments";
import { initials } from "@/components/dashboard-shell";

type Mode = "live" | "test";
type Day = { day: string; volume: number; count: number };
type CurrencyStats = {
  currency: string;
  todayVolume: number;
  todayCount: number;
  volume30d: number;
  count30d: number;
  successRate30d: number | null;
  fees30d?: number;
  profit30d?: number;
  daily: Day[];
};
type PaymentStats = {
  data: CurrencyStats[];
  pending: number;
  byMethod: { code: string; name: string; currency: string; volume: number; count: number; successRate: number | null }[];
  failures: { code: string; count: number }[];
  topMerchants: { id: string; name: string; currency: string; volume: number; count: number }[];
};

const FAILURES: Record<string, string> = {
  insufficient_funds: "Not enough money",
  customer_cancelled: "Customer cancelled",
  expired: "No answer in time",
  timeout: "No answer in time",
  declined: "Declined by gateway",
  gateway_unavailable: "Gateway unavailable",
  unknown: "Other",
};
const FAILURE_COLORS = ["bg-red-500", "bg-orange-400", "bg-amber-400", "bg-rose-300", "bg-ink-300"];

// Small line icons (24×24, stroke).
const ICONS = {
  volume: "M3 17l6-6 4 4 8-8M15 7h6v6",
  calendar: "M7 3v3M17 3v3M4 9h16M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z",
  check: "M20 6 9 17l-5-5",
  coins: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3ZM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  store: "M4 10v10h16V10M3 4h18l-1.5 6h-15L3 4ZM9 20v-5h6v5",
  review: "M9 12l2 2 4-4M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Z",
  payout: "M3 10h18M5 10V8l7-4 7 4v2M6 10v7M10 10v7M14 10v7M18 10v7M4 20h16",
  bank: "M4 7h16v12H4zM4 11h16M8 15h3",
  message: "M4 5h16v11H8l-4 4V5Z",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
  arrow: "M9 6l6 6-6 6",
} as const;

const Icon = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const percent = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const rateTone = (rate: number | null) => (rate === null ? "ink" : rate >= 0.9 ? "green" : rate >= 0.7 ? "amber" : "red");
const TONE_TEXT = { ink: "text-ink-400", green: "text-brand-700", amber: "text-amber-700", red: "text-red-600" };
const TONE_BAR = { ink: "bg-ink-200", green: "bg-brand-500", amber: "bg-amber-400", red: "bg-red-500" };

// 1284.50 → "$1.3K" for the chart axis.
const compactMoney = (minor: number, currency: string) => {
  const n = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(minor / 10 ** (DECIMALS[currency] ?? 2));
  return currency === "USD" ? `$${n}` : `${currency} ${n}`;
};

// A clean top for the axis: 1, 2 or 5 × 10ⁿ.
const niceTop = (max: number) => {
  if (max <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= max) ?? 10 * p;
};

const AdminOverviewPage = () => {
  const { me, stats } = useAdmin();
  const [mode, setMode] = useState<Mode>("live");
  const [currency, setCurrency] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [queue, setQueue] = useState<AdminMerchantRow[] | null>(null);
  const [activity, setActivity] = useState<AuditRow[] | null>(null);

  useEffect(() => {
    adminApi<{ data: AdminMerchantRow[] }>("/merchants?kybStatus=submitted").then((r) => setQueue(r.data.slice(0, 5)));
    adminApi<{ data: AuditRow[] }>("/audit?limit=7").then((r) => setActivity(r.data));
  }, []);

  useEffect(() => {
    adminApi<PaymentStats>(`/stats/payments?mode=${mode}`)
      .then((r) => {
        setPayments(r);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [mode]);

  const switchMode = (m: Mode) => {
    setPayments(null);
    setCurrency(null);
    setMode(m);
  };

  const s = payments?.data.find((d) => d.currency === currency) ?? payments?.data[0] ?? null;
  const methods = payments?.byMethod.filter((m) => m.currency === s?.currency) ?? [];
  const top = payments?.topMerchants.filter((m) => m.currency === s?.currency) ?? [];
  const failedTotal = payments?.failures.reduce((n, f) => n + f.count, 0) ?? 0;
  const chartTotal = s?.daily.reduce((n, d) => n + d.volume, 0) ?? 0;
  const chartCount = s?.daily.reduce((n, d) => n + d.count, 0) ?? 0;

  const todo = [
    { label: "Businesses to review", n: stats?.awaitingReview ?? 0, href: "/admin/review", icon: ICONS.review, hint: stats?.oldestSubmission ? `Oldest from ${formatDate(stats.oldestSubmission)}` : "Submitted documents" },
    { label: "Payouts waiting", n: stats?.payoutsWaiting ?? 0, href: "/admin/payouts", icon: ICONS.payout, hint: "Ready to send" },
    { label: "Payout accounts to check", n: stats?.unverifiedPayouts ?? 0, href: "/admin/merchants", icon: ICONS.bank, hint: "Bank and wallet details" },
    { label: "New messages", n: stats?.newMessages ?? 0, href: "/admin/messages", icon: ICONS.message, hint: "From businesses" },
    { label: "Payments still pending", n: payments?.pending ?? 0, href: "/admin/transactions", icon: ICONS.clock, hint: "Waiting for the customer" },
  ];
  const todoTotal = todo.reduce((n, t) => n + t.n, 0);

  return (
    <div className="grid gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-ink-500 uppercase">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            {greeting()}, {me.fullName.split(" ")[0]}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {payments && payments.data.length > 1 && s ? (
            <Segmented label="Currency" value={s.currency} onChange={setCurrency} options={payments.data.map((d) => ({ value: d.currency, label: d.currency }))} />
          ) : null}
          <Segmented
            label="Mode"
            value={mode}
            onChange={switchMode}
            options={[
              { value: "live", label: "Live" },
              { value: "test", label: "Test" },
            ]}
          />
        </div>
      </header>

      {mode === "test" ? <Alert tone="amber">Test mode: sandbox payments, no real money.</Alert> : null}
      {failed ? <Alert>Couldn&apos;t load the payment numbers. Refresh to try again.</Alert> : null}

      {/* Numbers */}
      <section aria-label="Key numbers" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={ICONS.volume} tint="bg-brand-50 text-brand-700" label="Volume today" value={s && formatMoney(s.todayVolume, s.currency)} hint={s && plural(s.todayCount, "payment")} loading={!payments}>
          {s ? <Sparkline values={s.daily.slice(-7).map((d) => d.volume)} /> : null}
        </Tile>
        <Tile icon={ICONS.calendar} tint="bg-navy-50 text-navy-700" label="Volume, 30 days" value={s && formatMoney(s.volume30d, s.currency)} hint={s && plural(s.count30d, "payment")} loading={!payments}>
          {s ? <Sparkline values={s.daily.map((d) => d.volume)} color="#3a5ba3" /> : null}
        </Tile>
        <Tile icon={ICONS.check} tint="bg-amber-50 text-amber-700" label="Success rate, 30 days" value={s && percent(s.successRate30d)} hint={s && plural(failedTotal, "failed payment")} loading={!payments}>
          {s ? (
            <span className="mt-4 block h-1.5 overflow-hidden rounded-full bg-ink-100">
              <span className={`block h-full rounded-full ${TONE_BAR[rateTone(s.successRate30d)]}`} style={{ width: `${(s.successRate30d ?? 0) * 100}%` }} />
            </span>
          ) : null}
        </Tile>
        {s?.profit30d !== undefined ? (
          <Tile icon={ICONS.coins} tint="bg-violet-50 text-violet-700" label="ImaraPay profit, 30 days" value={formatMoney(s.profit30d, s.currency)} hint={`${formatMoney(s.fees30d ?? 0, s.currency)} in fees`} />
        ) : (
          <Tile icon={ICONS.store} tint="bg-violet-50 text-violet-700" label="Active businesses" value={stats ? stats.active.toLocaleString() : undefined} hint={stats ? `${stats.newThisWeek} signed up this week` : undefined} loading={!stats} />
        )}
      </section>

      {/* Chart + to do */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 sm:px-6">
            <div>
              <h2 className="text-[15px] font-semibold text-ink-900">Payment volume</h2>
              <p className="mt-0.5 text-sm text-ink-500">Successful payments, all businesses, last 14 days</p>
            </div>
            {s ? (
              <dl className="flex gap-6 text-right">
                <div>
                  <dt className="text-xs text-ink-500">Total</dt>
                  <dd className="text-lg font-semibold text-ink-900 tabular-nums">{formatMoney(chartTotal, s.currency)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Payments</dt>
                  <dd className="text-lg font-semibold text-ink-900 tabular-nums">{chartCount.toLocaleString()}</dd>
                </div>
              </dl>
            ) : null}
          </div>
          <div className="px-5 pt-6 pb-5 sm:px-6">
            {!payments ? (
              <div className="h-64 animate-pulse rounded-xl bg-ink-50" />
            ) : s ? (
              <AreaChart days={s.daily} currency={s.currency} />
            ) : (
              <EmptyState title={`No ${mode} payments yet`} body={mode === "live" ? "Switch to Test to see sandbox payments." : "Sandbox payments from businesses appear here."} />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Needs attention" description={!stats ? undefined : todoTotal ? `${plural(todoTotal, "item")} waiting on the team` : "All clear. Nice work."} />
          <ul className="divide-y divide-ink-100">
            {todo.map((t) => (
              <li key={t.label}>
                <Link href={t.href} className="group flex items-center gap-3 px-5 py-3.5 hover:bg-ink-50/70 sm:px-6">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.n ? "bg-amber-50 text-amber-700" : "bg-ink-50 text-ink-400"}`}>
                    <Icon d={t.icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-medium ${t.n ? "text-ink-900" : "text-ink-600"}`}>{t.label}</span>
                    <span className="block truncate text-xs text-ink-500">{t.hint}</span>
                  </span>
                  {t.n ? (
                    <span className="grid h-6 min-w-6 place-items-center rounded-full bg-amber-500 px-2 text-xs font-semibold text-white tabular-nums">{t.n}</span>
                  ) : (
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-brand-600" aria-label="None">
                      <Icon d={ICONS.check} className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <Icon d={ICONS.arrow} className="h-4 w-4 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-500" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Review queue, only when something is waiting */}
      {queue?.length ? (
        <Card>
          <CardHeader title="Review queue" description={stats?.oldestSubmission ? `Oldest submitted ${formatDate(stats.oldestSubmission, true)}` : undefined} action={<HeaderLink href="/admin/review">Open queue</HeaderLink>} />
          <MerchantTable rows={queue} queue compact />
        </Card>
      ) : null}

      {/* Gateways + failures */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Gateways" description="Last 30 days" action={<HeaderLink href="/admin/gateways">All gateways</HeaderLink>} />
          {!payments ? (
            <Spinner />
          ) : methods.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="text-left text-xs text-ink-500">
                  <tr className="border-b border-ink-100">
                    <th className="px-5 py-2.5 font-medium sm:px-6">Gateway</th>
                    <th className="px-3 py-2.5 text-right font-medium">Payments</th>
                    <th className="px-3 py-2.5 text-right font-medium">Volume</th>
                    <th className="w-44 px-5 py-2.5 font-medium sm:px-6">Success rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {methods.map((m) => (
                    <tr key={m.code} className="hover:bg-ink-50/60">
                      <td className="px-5 py-3.5 sm:px-6">
                        <Link href={`/admin/gateways/${m.code}`} className="flex items-center gap-3 font-medium text-ink-900 hover:text-brand-700">
                          <MethodMark method={m.code} size="sm" />
                          {m.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5 text-right text-ink-700 tabular-nums">{m.count.toLocaleString()}</td>
                      <td className="px-3 py-3.5 text-right font-medium text-ink-900 tabular-nums">{formatMoney(m.volume, m.currency)}</td>
                      <td className="px-5 py-3.5 sm:px-6">
                        <span className="flex items-center gap-3">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                            <span className={`block h-full rounded-full ${TONE_BAR[rateTone(m.successRate)]}`} style={{ width: `${(m.successRate ?? 0) * 100}%` }} />
                          </span>
                          <span className={`w-10 text-right text-sm font-medium tabular-nums ${TONE_TEXT[rateTone(m.successRate)]}`}>{percent(m.successRate)}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No payments in 30 days" body="Gateways show here once businesses take payments." />
          )}
        </Card>

        <Card>
          <CardHeader title="Why payments failed" description={payments ? `${plural(failedTotal, "failed payment")}, last 30 days` : undefined} />
          {!payments ? (
            <Spinner />
          ) : payments.failures.length ? (
            <div className="grid gap-5 px-5 py-5 sm:px-6">
              <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                {payments.failures.slice(0, 5).map((f, i) => (
                  <span key={f.code} className={FAILURE_COLORS[i]} style={{ width: `${(f.count / failedTotal) * 100}%` }} />
                ))}
              </span>
              <ul className="grid gap-3">
                {payments.failures.slice(0, 5).map((f, i) => (
                  <li key={f.code} className="flex items-center gap-3 text-sm">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${FAILURE_COLORS[i]}`} />
                    <span className="min-w-0 flex-1 truncate text-ink-700">{FAILURES[f.code] ?? f.code.replaceAll("_", " ")}</span>
                    <span className="font-medium text-ink-900 tabular-nums">{f.count.toLocaleString()}</span>
                    <span className="w-10 text-right text-xs text-ink-500 tabular-nums">{Math.round((f.count / failedTotal) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title="No failed payments" body="Every payment in the last 30 days went through." />
          )}
        </Card>
      </div>

      {/* Businesses, top businesses, activity */}
      <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Businesses" description={stats ? `${stats.total} in total` : undefined} action={<HeaderLink href="/admin/merchants">All</HeaderLink>} />
          {!stats ? (
            <Spinner />
          ) : (
            <div className="grid gap-5 px-5 py-5 sm:px-6">
              <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ink-100">
                <span className="bg-brand-500" style={{ width: `${(stats.active / Math.max(1, stats.total)) * 100}%` }} />
                <span className="bg-amber-400" style={{ width: `${(stats.pending / Math.max(1, stats.total)) * 100}%` }} />
                <span className="bg-red-400" style={{ width: `${(stats.suspended / Math.max(1, stats.total)) * 100}%` }} />
              </span>
              <dl className="grid grid-cols-3 gap-2">
                <Count label="Active" n={stats.active} dot="bg-brand-500" />
                <Count label="Not verified" n={stats.pending} dot="bg-amber-400" />
                <Count label="Suspended" n={stats.suspended} dot="bg-red-400" />
              </dl>
              <div className="grid gap-3 border-t border-ink-100 pt-4">
                <p className="text-xs font-medium tracking-wide text-ink-500 uppercase">By country</p>
                {stats.byCountry.map((c) => (
                  <div key={c.country} className="grid gap-1.5">
                    <span className="flex justify-between gap-3 text-sm">
                      <span className="truncate text-ink-700">{COUNTRIES[c.country] ?? c.country}</span>
                      <span className="font-medium text-ink-900 tabular-nums">{c.n.toLocaleString()}</span>
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-ink-100">
                      <span className="block h-full rounded-full bg-navy-400" style={{ width: `${(c.n / Math.max(1, stats.total)) * 100}%` }} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Top businesses" description="By volume, last 30 days" />
          {!payments ? (
            <Spinner />
          ) : top.length ? (
            <ol className="divide-y divide-ink-100">
              {top.map((m) => (
                <li key={m.id}>
                  <Link href={`/admin/merchants/${m.id}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-ink-50/60 sm:px-6">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-xs font-semibold text-brand-700">{initials(m.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink-900">{m.name}</span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-ink-100">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(m.volume / Math.max(1, top[0].volume)) * 100}%` }} />
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold text-ink-900 tabular-nums">{formatMoney(m.volume, m.currency)}</span>
                      <span className="block text-xs text-ink-500">{plural(m.count, "payment")}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No payments yet" body="Businesses with the most volume show here." />
          )}
        </Card>

        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader title="Recent activity" action={<HeaderLink href="/admin/audit">Audit log</HeaderLink>} />
          {!activity ? (
            <Spinner />
          ) : (
            <ul className="px-5 py-4 sm:px-6">
              {activity.map((a, i) => (
                <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < activity.length - 1 ? <span className="absolute top-8 bottom-0 left-[15px] w-px bg-ink-100" aria-hidden="true" /> : null}
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-50 text-[11px] font-semibold text-navy-700">{initials(a.actorName ?? "System")}</span>
                  <span className="min-w-0 pt-0.5 text-sm">
                    <span className="block text-ink-700">
                      <span className="font-medium text-ink-900">{a.actorName ?? "System"}</span> {describeAction(a.action)}
                      {a.merchantName ? (
                        <>
                          {" · "}
                          <Link href={`/admin/merchants/${a.merchantId}`} className="text-brand-700 hover:underline">
                            {a.merchantName}
                          </Link>
                        </>
                      ) : null}
                    </span>
                    <span className="block text-xs text-ink-500" title={formatDate(a.createdAt, true)}>
                      {timeAgo(a.createdAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};

export default AdminOverviewPage;

const HeaderLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="text-sm font-medium text-brand-700 hover:text-brand-800">
    {children}
  </Link>
);

const Tile = ({ icon, tint, label, value, hint, loading = false, children }: { icon: string; tint: string; label: string; value?: string | null; hint?: string | null; loading?: boolean; children?: ReactNode }) => (
  <div className="flex flex-col rounded-2xl border border-ink-100 bg-white p-5">
    <div className="flex items-center gap-3">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tint}`}>
        <Icon d={icon} />
      </span>
      <p className="text-sm font-medium text-ink-600">{label}</p>
    </div>
    {loading ? (
      <span className="mt-4 block h-8 w-28 animate-pulse rounded bg-ink-100" />
    ) : (
      <p className="mt-4 text-[28px] leading-8 font-semibold tracking-tight text-ink-900 tabular-nums">{value ?? "–"}</p>
    )}
    <p className="mt-1 text-xs text-ink-500">{loading ? " " : (hint ?? "No payments yet")}</p>
    <div className="mt-auto">{loading ? null : children}</div>
  </div>
);

// A tiny line of the last few days, for a tile.
const Sparkline = ({ values, color = "#14a858" }: { values: number[]; color?: string }) => {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${28 - (v / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-3 h-8 w-full" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

// A smooth area of daily volume. Hover a day for its numbers.
const AreaChart = ({ days, currency }: { days: Day[]; currency: string }) => {
  const top = niceTop(Math.max(...days.map((d) => d.volume)));
  const ticks = [top, top * 0.75, top / 2, top / 4, 0];
  const last = days.length - 1;
  const x = (i: number) => ((i + 0.5) / days.length) * 100; // the middle of each day's column
  const y = (v: number) => 100 - (v / top) * 100;
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.volume)}`).join(" ");

  return (
    <figure className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
      <div className="relative h-60 text-right text-[11px] text-ink-400 tabular-nums" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}>
            {compactMoney(t, currency)}
          </span>
        ))}
      </div>

      <div className="relative h-60">
        {ticks.map((t, i) => (
          <span key={t} className={`absolute inset-x-0 border-t ${i === ticks.length - 1 ? "border-ink-200" : "border-dashed border-ink-100"}`} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} aria-hidden="true" />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="volume-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14a858" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#14a858" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${x(last)},100 L${x(0)},100 Z`} fill="url(#volume-fill)" />
          <path d={line} fill="none" stroke="#12964e" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>

        <div className="absolute inset-0 flex">
          {days.map((d, i) => {
            const today = i === last;
            return (
              <div key={d.day} className="group relative h-full flex-1" tabIndex={0} aria-label={`${today ? "Today" : dayLabel(d.day)}: ${formatMoney(d.volume, currency)}, ${plural(d.count, "payment")}`}>
                <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink-200 opacity-0 group-hover:opacity-100 group-focus:opacity-100" />
                <span
                  className={`absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-brand-600 shadow ${today ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus:opacity-100"}`}
                  style={{ left: "50%", bottom: `${100 - y(d.volume)}%` }}
                />
                <span
                  className={`pointer-events-none absolute z-10 mb-3 rounded-lg bg-navy-950 px-2.5 py-1.5 text-[11px] whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus:opacity-100 ${i > last - 3 ? "right-0" : i < 3 ? "left-0" : "left-1/2 -translate-x-1/2"}`}
                  style={{ bottom: `${100 - y(d.volume)}%` }}
                >
                  <span className="block font-semibold">{formatMoney(d.volume, currency)}</span>
                  <span className="block text-ink-300">
                    {today ? "Today" : dayLabel(d.day)} · {plural(d.count, "payment")}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div />
      <div className="mt-2 flex">
        {days.map((d, i) => (
          <span key={d.day} className={`flex-1 text-center text-[11px] whitespace-nowrap ${i === last ? "font-semibold text-ink-900" : "text-ink-400"}`}>
            {i === last ? "Today" : i % 3 === last % 3 && i < last - 1 ? dayLabel(d.day) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
};

const Count = ({ label, n, dot }: { label: string; n: number; dot: string }) => (
  <div className="flex min-w-0 flex-col-reverse rounded-xl bg-ink-50 px-2.5 py-2.5">
    <dt className="flex items-center gap-1.5 text-xs whitespace-nowrap text-ink-500">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </dt>
    <dd className="text-lg font-semibold text-ink-900 tabular-nums">{n.toLocaleString()}</dd>
  </div>
);
