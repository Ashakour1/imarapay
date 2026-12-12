"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";
import { canBuild, formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Alert, Button, Card, EmptyState, Input, PageHeader, Spinner } from "@/components/ui";
import { ExportButton } from "@/components/export-button";
import { CustomerModal, type Customer } from "@/components/customer-modal";

type Page = { data: Customer[]; has_more: boolean };

export default function CustomersPage() {
  const router = useRouter();
  const { me } = useSession();
  const { mode } = useMode();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const editor = canBuild(me.user.role);

  const query = (after?: string) => {
    const p = new URLSearchParams({ mode, limit: "25" });
    if (q.trim()) p.set("q", q.trim());
    if (after) p.set("starting_after", after);
    return `/customers?${p}`;
  };

  useEffect(() => {
    const t = setTimeout(() => {
      api<Page>(query())
        .then((r) => {
          setRows(r.data);
          setHasMore(r.has_more);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, q]);

  async function loadMore() {
    if (!rows?.length) return;
    setLoadingMore(true);
    try {
      const r = await api<Page>(query(rows[rows.length - 1].id));
      setRows([...rows, ...r.data]);
      setHasMore(r.has_more);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Customers"
        description="People who pay you. A profile is created the first time a phone number pays, or add one yourself."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton path={`/exports/customers?mode=${mode}`} onError={setError} />
            {editor ? <Button onClick={() => setAdding(true)}>Add customer</Button> : null}
          </div>
        }
      />
      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="w-full sm:w-80">
          <Input aria-label="Search customers" placeholder="Search name, email, phone or ID" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
        </div>
        <Card>
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState
              title={q ? "No customers match" : "No customers yet"}
              body={q ? "Try a full phone number with country code, a name or an email." : "Customers appear here after their first payment."}
              action={editor && !q ? <Button onClick={() => setAdding(true)}>Add customer</Button> : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-ink-100 text-left text-xs font-medium text-ink-500">
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-3 py-3">Phone</th>
                    <th className="px-3 py-3 text-right">Payments</th>
                    <th className="px-3 py-3 text-right">Total paid</th>
                    <th className="px-5 py-3">Last payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {rows.map((c) => (
                    <tr key={c.id} onClick={() => router.push(`/customers/${c.id}`)} className="cursor-pointer hover:bg-ink-50">
                      <td className="px-5 py-3">
                        <Link href={`/customers/${c.id}`} className="font-medium text-ink-900" onClick={(e) => e.stopPropagation()}>
                          {c.name ?? <span className="text-ink-500">No name</span>}
                        </Link>
                        <div className="text-ink-500">{c.email ?? c.id}</div>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-ink-700">{c.phone ?? "—"}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{c.stats?.payments ?? 0}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {Object.entries(c.stats?.total_paid ?? {}).length
                          ? Object.entries(c.stats!.total_paid).map(([cur, n]) => <div key={cur}>{formatMoney(n, cur)}</div>)
                          : "—"}
                      </td>
                      <td className="px-5 py-3 text-ink-600">{c.stats?.last_payment_at ? formatDate(c.stats.last_payment_at, true) : "—"}</td>
                    </tr>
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
      </div>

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
    </>
  );
}
