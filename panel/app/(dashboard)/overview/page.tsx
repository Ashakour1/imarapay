"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { API_URL, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useMode } from "@/lib/mode";
import { COUNTRIES, canManage } from "@/lib/format";
import { DECIMALS, formatMoney, type Transaction } from "@/lib/money";
import { Badge, type Tone } from "@/components/ui";
import { ButtonLink } from "@/components/admin/page-parts";
import { TransactionTable } from "@/components/payments";
import { CustomerAvatar, paidTotals, type CustomerSummary } from "@/components/customer-modal";

type Stat = {
  currency: string;
  todayVolume: number;
  todayCount: number;
  volume30d: number;
  successRate30d: number | null;
  daily: { day: string; volume: number; count: number }[];
};

const STATUS: Record<string, { text: string; tone: Tone; line: string }> = {
  not_started: { text: "Not verified", tone: "amber", line: "You can build with test keys. Verify your business to take real payments." },
  submitted: { text: "In review", tone: "blue", line: "We're checking your documents. Keep building with test keys meanwhile." },
  approved: { text: "Verified", tone: "green", line: "Your business is verified and can take live payments." },
  rejected: { text: "Needs changes", tone: "red", line: "Some documents need changes before you can take live payments." },
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short" });

// 1,284 → "$1.3K" for axis ticks.
const compactMoney = (minor: number, currency: string) => {
  const major = minor / 10 ** (DECIMALS[currency] ?? 2);
  const n = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(major);
  return currency === "USD" ? `$${n}` : `${currency} ${n}`;
};

// A clean top for the axis: 1, 2 or 5 × 10ⁿ.
const niceTop = (max: number) => {
  if (max <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= max) ?? 10 * p;
};

export default function OverviewPage() {
  const { me } = useSession();
  const { mode } = useMode();
  const { merchant, counts, user } = me;
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [currency, setCurrency] = useState<string | null>(null);
  const [customers, setCustomers] = useState<CustomerSummary | null>(null);

  useEffect(() => {
    Promise.all([api<{ data: Stat[] }>(`/stats?mode=${mode}`), api<{ data: Transaction[] }>(`/transactions?mode=${mode}&limit=6`)])
      .then(([s, t]) => {
        setStats(s.data);
        setRecent(t.data);
      })
      .catch(() => setStats([]));
    api<CustomerSummary>(`/customers/summary?mode=${mode}`)
      .then(setCustomers)
      .catch(() => setCustomers(null));
  }, [mode]);

  const status = STATUS[merchant.kybStatus];
  const verified = merchant.kybStatus === "approved";
  const developer = user.role !== "viewer";

  const steps = [
    { label: "Add business details", done: Boolean(merchant.tradingName && merchant.website), href: "/business" },
    { label: "Verify your business", done: verified, pending: merchant.kybStatus === "submitted", href: "/verification" },
    { label: "Add a payout account", done: counts.payoutAccounts > 0, href: "/payout-accounts", show: canManage(user.role) },
    { label: "Create an API key", done: counts.activeKeys > 0, href: "/api-keys", show: developer },
  ].filter((s) => s.show !== false);
  const stepsDone = steps.filter((s) => s.done).length;

  const s = stats?.find((x) => x.currency === currency) ?? stats?.[0] ?? null;
  const week = s ? s.daily.reduce((sum, d) => sum + d.volume, 0) : 0;
  const weekCount = s ? s.daily.reduce((sum, d) => sum + d.count, 0) : 0;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 py-1">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={status.tone}>{status.text}</Badge>
            {mode === "test" ? <Badge tone="amber">Test data</Badge> : null}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy-900">
            {greeting()}, {user.fullName.split(" ")[0]}
          </h1>
          <p className="mt-0.5 text-sm text-ink-500">{status.line}</p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/transactions" variant="secondary">
            Payments
          </ButtonLink>
          {developer ? <ButtonLink href="/api-keys">API keys</ButtonLink> : null}
        </div>
      </header>

      {/* Numbers */}
      <section aria-label="Sales" className="grid gap-3">
        {stats && stats.length > 1 ? (
          <div className="flex justify-end">
            <div className="flex gap-1 rounded-lg bg-white p-0.5 ring-1 ring-ink-100" role="radiogroup" aria-label="Currency">
              {stats.map((x) => (
                <button
                  key={x.currency}
                  role="radio"
                  aria-checked={x.currency === s?.currency}
                  onClick={() => setCurrency(x.currency)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${x.currency === s?.currency ? "bg-navy-800 text-white" : "text-ink-500 hover:text-ink-800"}`}
                >
                  {x.currency}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Today" value={s ? formatMoney(s.todayVolume, s.currency) : undefined} hint={s ? `${s.todayCount} payment${s.todayCount === 1 ? "" : "s"}` : undefined} empty={stats?.length === 0} />
          <Tile label="Last 7 days" value={s ? formatMoney(week, s.currency) : undefined} hint={s ? `${weekCount} payment${weekCount === 1 ? "" : "s"}` : undefined} empty={stats?.length === 0} />
          <Tile label="Last 30 days" value={s ? formatMoney(s.volume30d, s.currency) : undefined} hint="Successful payments" empty={stats?.length === 0} />
          <Tile
            label="Success rate"
            value={s ? (s.successRate30d === null ? "No data" : `${Math.round(s.successRate30d * 100)}%`) : undefined}
            hint="Last 30 days"
            empty={stats?.length === 0}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main column */}
        <div className="grid min-w-0 content-start gap-6">
          {stats === null ? (
            <Panel>
              <div className="h-64 animate-pulse rounded-xl bg-ink-50" />
            </Panel>
          ) : s ? (
            <SalesChart stat={s} total={week} />
          ) : (
            <FirstPayment mode={mode} developer={developer} />
          )}

          {recent.length ? (
            <Panel title="Latest payments" action={<Link href="/transactions" className="text-sm font-medium text-navy-700 hover:text-navy-900">View all</Link>} flush>
              <TransactionTable rows={recent} hrefBase="/transactions" />
            </Panel>
          ) : null}
        </div>

        {/* Side column */}
        <aside className="grid content-start gap-6">
          {stepsDone < steps.length ? (
            <Panel title="Get ready for live payments" action={<span className="text-xs font-medium text-ink-500 tabular-nums">{stepsDone} of {steps.length}</span>}>
              <div className="mb-4 flex gap-1" aria-hidden="true">
                {steps.map((step) => (
                  <span key={step.label} className={`h-1.5 flex-1 rounded-full ${step.done ? "bg-brand-500" : step.pending ? "bg-blue-300" : "bg-ink-100"}`} />
                ))}
              </div>
              <ol className="grid gap-1">
                {steps.map((step) => (
                  <li key={step.label}>
                    <Link href={step.href} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-ink-50">
                      <StepMark done={step.done} pending={Boolean(step.pending)} />
                      <span className={`flex-1 text-sm ${step.done ? "text-ink-400 line-through" : "font-medium text-ink-800"}`}>{step.label}</span>
                      {step.pending ? <span className="text-xs text-blue-700">In review</span> : null}
                      {!step.done && !step.pending ? <Chevron /> : null}
                    </Link>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}

          {customers?.total ? <TopCustomers summary={customers} /> : null}

          <Panel title="Integration">
            <dl className="grid gap-3 text-sm">
              <CopyRow label="API base URL" value={`${API_URL}/v1`} />
              <Row k="Active API keys" v={String(counts.activeKeys)} />
              <Row k="Team members" v={String(counts.users)} />
            </dl>
          </Panel>

          <Panel title="Your business" action={<Link href="/business" className="text-sm font-medium text-navy-700 hover:text-navy-900">Edit</Link>}>
            <dl className="grid gap-3 text-sm">
              <Row k="Name" v={merchant.tradingName || merchant.legalName} />
              <Row k="Country" v={COUNTRIES[merchant.country] ?? merchant.country} />
              <Row k="Plan" v={merchant.tierName} />
            </dl>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

/** Daily sales for the last 7 days: one column per day, today highlighted. */
function SalesChart({ stat, total }: { stat: Stat; total: number }) {
  const top = niceTop(Math.max(...stat.daily.map((d) => d.volume)));
  const ticks = [top, top / 2, 0];
  const last = stat.daily.length - 1;

  return (
    <Panel title="Sales, last 7 days" action={<span className="text-sm font-semibold text-ink-900 tabular-nums">{formatMoney(total, stat.currency)}</span>}>
      <figure className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        {/* Y axis */}
        <div className="relative h-52 text-right text-[11px] text-ink-400 tabular-nums" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}>
              {compactMoney(t, stat.currency)}
            </span>
          ))}
        </div>

        {/* Plot */}
        <div className="relative h-52">
          {ticks.map((t, i) => (
            <span key={t} className="absolute inset-x-0 border-t border-ink-100" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} aria-hidden="true" />
          ))}
          <div className="absolute inset-0 flex items-end" role="img" aria-label={`Daily sales for the last 7 days, total ${formatMoney(total, stat.currency)}. Details in the table below.`}>
            {stat.daily.map((d, i) => {
              const today = i === last;
              const height = d.volume ? Math.max(2, (d.volume / top) * 100) : 0;
              return (
                <div key={d.day} className="group relative flex h-full flex-1 items-end justify-center">
                  {/* Tooltip */}
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-navy-950 px-2.5 py-1.5 text-[11px] whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                    <span className="block font-semibold">{formatMoney(d.volume, stat.currency)}</span>
                    <span className="block text-ink-300">
                      {today ? "Today" : dayLabel(d.day)} · {d.count} payment{d.count === 1 ? "" : "s"}
                    </span>
                  </span>
                  {/* Today's value on its cap */}
                  {today && d.volume ? (
                    <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold text-ink-900 tabular-nums" style={{ bottom: `calc(${height}% + 4px)` }}>
                      {compactMoney(d.volume, stat.currency)}
                    </span>
                  ) : null}
                  <span className={`block w-full max-w-6 rounded-t ${today ? "bg-brand-500" : "bg-navy-400 group-hover:bg-navy-500"}`} style={{ height: `${height}%` }} />
                </div>
              );
            })}
          </div>
        </div>

        {/* X axis */}
        <div />
        <div className="mt-2 flex">
          {stat.daily.map((d, i) => (
            <span key={d.day} className={`flex-1 text-center text-[11px] ${i === last ? "font-semibold text-ink-900" : "text-ink-400"}`}>
              {i === last ? "Today" : dayLabel(d.day)}
            </span>
          ))}
        </div>
      </figure>

      {/* The same numbers as a table, for screen readers */}
      <table className="sr-only">
        <caption>Daily sales, last 7 days</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Sales</th>
            <th>Payments</th>
          </tr>
        </thead>
        <tbody>
          {stat.daily.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>{formatMoney(d.volume, stat.currency)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

/** The 5 customers who paid the most, with the customer counts. */
function TopCustomers({ summary }: { summary: CustomerSummary }) {
  const counts: [string, number][] = [
    ["Customers", summary.total],
    ["New, 30d", summary.new30d],
    ["Returning", summary.returning],
  ];
  return (
    <Panel title="Top customers" action={<Link href="/customers" className="text-sm font-medium text-navy-700 hover:text-navy-900">View all</Link>} flush>
      <dl className="grid grid-cols-3 divide-x divide-ink-100 border-b border-ink-100 text-center">
        {counts.map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse px-2 py-3">
            <dt className="text-[11px] text-ink-500">{k}</dt>
            <dd className="text-lg font-semibold text-navy-900 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {summary.top.length ? (
        <ol className="divide-y divide-ink-100">
          {summary.top.map((c) => (
            <li key={c.id}>
              <Link href={`/customers/${c.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-ink-50">
                <CustomerAvatar customer={c} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-900">{c.name ?? c.phone ?? c.id}</span>
                  <span className="block text-xs text-ink-500">
                    {c.stats?.payments ?? 0} payment{c.stats?.payments === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="text-right text-sm font-semibold text-ink-900 tabular-nums">
                  {paidTotals(c).map(([cur, n]) => (
                    <span key={cur} className="block">
                      {formatMoney(n, cur)}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-5 py-4 text-sm text-ink-500">No paying customers yet.</p>
      )}
    </Panel>
  );
}

/** Shown before the first payment in this mode: how to make one. */
function FirstPayment({ mode, developer }: { mode: string; developer: boolean }) {
  if (mode === "live") {
    return (
      <Panel title="No live payments yet">
        <p className="text-sm text-ink-500">Once your website or app uses a live API key, real payments and your sales chart appear here.</p>
      </Panel>
    );
  }
  return (
    <Panel title="Make your first test payment" action={developer ? <ButtonLink href="/api-keys" size="sm">Get a test key</ButtonLink> : null}>
      <p className="mb-3 text-sm text-ink-500">Send one request with your test key. No real money moves; the last 4 digits of the phone pick the result.</p>
      <pre className="overflow-x-auto rounded-xl bg-navy-950 p-4 font-mono text-[12px] leading-relaxed text-ink-200">
        {`curl ${API_URL}/v1/payments \\
  -H "Authorization: Bearer sk_test_…" \\
  -H "Content-Type: application/json" \\
  -d '{ "amount": 25.00, "currency": "USD", "method": "zaad", "phone": "+252631234567" }'`}
      </pre>
      <p className="mt-3 text-xs text-ink-500">Phone ending 0001: not enough money · 0002: customer cancels · 0003: no answer · anything else succeeds.</p>
    </Panel>
  );
}

function Tile({ label, value, hint, empty }: { label: string; value?: string; hint?: string; empty?: boolean }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white px-4 py-3.5">
      <p className="text-xs font-medium text-ink-500">{label}</p>
      {value !== undefined ? (
        <p className="mt-1 text-xl font-semibold tracking-tight text-navy-900 tabular-nums">{value}</p>
      ) : empty ? (
        <p className="mt-1 text-xl font-semibold tracking-tight text-ink-300">–</p>
      ) : (
        <span className="mt-2 block h-6 w-24 animate-pulse rounded bg-ink-100" />
      )}
      <p className="mt-0.5 text-xs text-ink-400">{empty ? "No payments yet" : (hint ?? " ")}</p>
    </div>
  );
}

function Panel({ title, action, flush = false, children }: { title?: string; action?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

function StepMark({ done, pending }: { done: boolean; pending: boolean }) {
  if (done)
    return (
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-500 text-white">
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12 4 4 10-10" />
        </svg>
      </span>
    );
  return <span className={`h-5 w-5 shrink-0 rounded-full border-2 ${pending ? "border-blue-400 bg-blue-50" : "border-ink-200"}`} />;
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-navy-700" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-500">{k}</dt>
      <dd className="truncate text-right font-medium text-ink-900">{v}</dd>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1.5">
      <dt className="text-ink-500">{label}</dt>
      <dd className="flex items-center gap-2 rounded-lg bg-ink-50 py-1 pr-1 pl-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink-900">{value}</code>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(value)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
          className="rounded-md px-2 py-1 text-xs font-medium text-navy-700 hover:bg-white"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </dd>
    </div>
  );
}
