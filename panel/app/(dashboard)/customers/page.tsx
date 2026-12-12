"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { canBuild, formatDate, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { CustomerAvatar, CustomerModal, paidTotals, type Customer, type CustomerSummary } from "@/components/customer-modal";

type Page = { data: Customer[]; hasMore: boolean };

export default function CustomersPage() {
  const router = useRouter();
  const { me } = useSession();
  const { mode } = useMode();
  const editor = canBuild(me.user.role);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const query = (after?: string) => {
    const p = new URLSearchParams({ mode, limit: "25" });
    if (q.trim()) p.set("q", q.trim());
    if (after) p.set("starting_after", after);
    return `/customers?${p}`;
  };

  useEffect(() => {
    api<CustomerSummary>(`/customers/summary?mode=${mode}`)
      .then(setSummary)
      .catch((e) => setError(e.message));
  }, [mode]);

  useEffect(() => {
    const t = setTimeout(() => {
      api<Page>(query())
        .then((r) => {
          setRows(r.data);
          setHasMore(r.hasMore);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, q]);

  const loadMore = async () => {
    if (!rows?.length) return;
    setLoadingMore(true);
    try {
      const r = await api<Page>(query(rows[rows.length - 1].id));
      setRows([...rows, ...r.data]);
      setHasMore(r.hasMore);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const returningShare = summary?.paying ? Math.round((summary.returning / summary.paying) * 100) : null;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 py-1">
      <PageHeader
        title="Customers"
        description="People who pay you. A profile is made the first time a phone number pays, or you can add one yourself."
        action={editor ? <Button onClick={() => setAdding(true)}>Add customer</Button> : null}
      />

      {error ? <Alert>{error}</Alert> : null}

      <section aria-label="Customer numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Customers" value={summary?.total} hint="All profiles" />
        <Stat label="New" value={summary?.new30d} hint="Last 30 days" />
        <Stat label="Paying" value={summary?.paying} hint="Paid at least once" />
        <Stat label="Returning" value={summary?.returning} hint={returningShare === null ? "Paid 2+ times" : `${returningShare}% of paying customers`} />
      </section>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5 sm:px-6">
          <div className="relative w-full sm:w-80">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              aria-label="Search customers"
              placeholder="Name, email, phone or ID"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-9 w-full rounded-lg border border-ink-200 bg-white pr-3 pl-9 text-sm text-ink-900 placeholder:text-ink-400 focus:border-navy-500 focus:ring-2 focus:ring-navy-100 focus:outline-none"
            />
          </div>
          {rows ? (
            <p className="text-xs text-ink-500 tabular-nums">
              {rows.length}
              {hasMore ? "+" : ""} {rows.length === 1 ? "customer" : "customers"}
            </p>
          ) : null}
        </div>

        {!rows ? (
          <SkeletonRows />
        ) : rows.length === 0 ? (
          <EmptyState
            title={q ? "No customers match" : "No customers yet"}
            body={q ? "Try a name, an email, the last 4 digits of the phone or the full number with country code." : "Customers show up here after their first payment."}
            action={editor && !q ? <Button onClick={() => setAdding(true)}>Add customer</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-ink-100 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium sm:px-6">Customer</th>
                  <th className="px-3 py-2.5 font-medium">Phone</th>
                  <th className="px-3 py-2.5 text-right font-medium">Payments</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total paid</th>
                  <th className="px-3 py-2.5 font-medium">Last payment</th>
                  <th className="w-10 px-5 py-2.5 sm:px-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((c) => (
                  <CustomerRow key={c.id} c={c} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {hasMore ? (
        <Button variant="secondary" className="justify-self-center" loading={loadingMore} onClick={loadMore}>
          Load more
        </Button>
      ) : null}

      {adding ? (
        <CustomerModal
          mode={mode}
          onClose={() => setAdding(false)}
          onSaved={(c) => {
            setAdding(false);
            router.push(`/customers/${c.id}`);
          }}
        />
      ) : null}
    </div>
  );
}

function CustomerRow({ c }: { c: Customer }) {
  const totals = paidTotals(c);
  const payments = c.stats?.payments ?? 0;
  const last = c.stats?.last_payment_at ?? null;
  return (
    <tr className="group relative hover:bg-ink-50/70">
      <td className="px-5 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <CustomerAvatar customer={c} />
          <div className="min-w-0">
            <Link href={`/customers/${c.id}`} className="block truncate font-medium text-ink-900 after:absolute after:inset-0 group-hover:text-navy-700">
              {c.name ?? <span className="text-ink-500">No name</span>}
            </Link>
            <span className="block truncate text-xs text-ink-500">{c.email ?? <span className="font-mono">{c.id}</span>}</span>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 font-mono text-[13px] text-ink-700">{c.phone ?? <span className="font-sans text-ink-400">No phone</span>}</td>
      <td className="px-3 py-3 text-right tabular-nums">
        {payments > 1 ? <Badge tone="green">{payments} · returning</Badge> : <span className="text-ink-700">{payments}</span>}
      </td>
      <td className="px-3 py-3 text-right font-semibold text-ink-900 tabular-nums">
        {totals.length ? totals.map(([cur, n]) => <div key={cur}>{formatMoney(n, cur)}</div>) : <span className="font-normal text-ink-400">–</span>}
      </td>
      <td className="px-3 py-3 text-ink-600" title={last ? formatDate(last, true) : undefined}>
        {last ? timeAgo(last) : <span className="text-ink-400">Not yet</span>}
      </td>
      <td className="px-5 py-3 text-right sm:px-6">
        <svg viewBox="0 0 24 24" className="ml-auto h-4 w-4 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-navy-700" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </td>
    </tr>
  );
}

function Stat({ label, value, hint }: { label: string; value?: number; hint: string }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white px-4 py-3.5">
      <p className="text-xs font-medium text-ink-500">{label}</p>
      {value === undefined ? (
        <span className="mt-2 block h-6 w-16 animate-pulse rounded bg-ink-100" />
      ) : (
        <p className="mt-1 text-xl font-semibold tracking-tight text-navy-900 tabular-nums">{value.toLocaleString("en-US")}</p>
      )}
      <p className="mt-0.5 text-xs text-ink-400">{hint}</p>
    </div>
  );
}

function SkeletonRows() {
  return (
    <ul className="divide-y divide-ink-100" aria-label="Loading customers">
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
          <span className="h-9 w-9 animate-pulse rounded-full bg-ink-100" />
          <span className="grid flex-1 gap-1.5">
            <span className="h-3 w-40 animate-pulse rounded bg-ink-100" />
            <span className="h-2.5 w-24 animate-pulse rounded bg-ink-50" />
          </span>
          <span className="h-3 w-16 animate-pulse rounded bg-ink-100" />
        </li>
      ))}
    </ul>
  );
}
