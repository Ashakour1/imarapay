"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { canBuild, canManage, formatDate } from "@/lib/format";
import { formatMoney, type Transaction } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Modal, Spinner } from "@/components/ui";
import { TransactionTable } from "@/components/payments";
import { CustomerAvatar, CustomerModal, type Customer } from "@/components/customer-modal";

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useSession();
  const [c, setC] = useState<Customer | null>(null);
  const [txns, setTxns] = useState<Transaction[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Customer>(`/customers/${id}`)
      .then((cus) => {
        setC(cus);
        return api<{ data: Transaction[] }>(`/transactions?mode=${cus.mode}&customer=${id}&limit=50`);
      })
      .then((r) => setTxns(r.data))
      .catch((e) => setError(e.message));
  }, [id]);

  if (!c) return error ? <Alert>{error}</Alert> : <Spinner />;
  const totals = Object.entries(c.stats?.total_paid ?? {});

  return (
    <>
      <Link href="/customers" className="mb-3 inline-block text-sm text-ink-500 hover:text-ink-800">
        ← Customers
      </Link>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <CustomerAvatar customer={c} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-ink-900">{c.name ?? c.phone ?? c.id}</h1>
              {(c.stats?.payments ?? 0) > 1 ? <Badge tone="green">Returning</Badge> : null}
            </div>
            <p className="mt-0.5 text-sm text-ink-500">
              Customer since {formatDate(c.created_at)}
              {c.email ? ` · ${c.email}` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {canBuild(me.user.role) ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : null}
          {canManage(me.user.role) ? (
            <Button variant="danger" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          ) : null}
        </div>
      </header>
      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="px-5 py-4">
            <div className="text-xs text-ink-500">Successful payments</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">{c.stats?.payments ?? 0}</div>
          </Card>
          <Card className="px-5 py-4">
            <div className="text-xs text-ink-500">Total paid (after refunds)</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">
              {totals.length ? totals.map(([cur, n]) => <div key={cur}>{formatMoney(n, cur)}</div>) : "—"}
            </div>
          </Card>
          <Card className="px-5 py-4">
            <div className="text-xs text-ink-500">Last payment</div>
            <div className="mt-1 text-lg font-semibold text-ink-900">{c.stats?.last_payment_at ? formatDate(c.stats.last_payment_at, true) : "—"}</div>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card className="self-start">
            <CardHeader title="Payments" />
            {!txns ? (
              <Spinner />
            ) : txns.length === 0 ? (
              <EmptyState title="No payments yet" body="Charge this customer with customer: { id } in the API." />
            ) : (
              <TransactionTable rows={txns} hrefBase="/transactions" />
            )}
          </Card>
          <Card className="self-start">
            <CardHeader title="Profile" />
            <dl className="grid gap-3 px-5 py-4 text-sm sm:px-6">
              <Item k="Name">{c.name ?? "—"}</Item>
              <Item k="Email">{c.email ?? "—"}</Item>
              <Item k="Phone">{c.phone ?? "—"}</Item>
              <Item k="Customer ID">
                <code className="font-mono text-[13px] break-all">{c.id}</code>
              </Item>
              <Item k="Mode">{c.mode === "live" ? <Badge tone="green">Live</Badge> : <Badge tone="amber">Test</Badge>}</Item>
              {Object.entries(c.metadata).map(([k, v]) => (
                <Item key={k} k={`metadata.${k}`}>
                  {v}
                </Item>
              ))}
            </dl>
          </Card>
        </div>
      </div>

      {editing ? (
        <CustomerModal
          mode={c.mode}
          customer={c}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setC(saved);
            setEditing(false);
          }}
        />
      ) : null}
      <Modal open={deleting} title="Delete this customer?" onClose={() => setDeleting(false)}>
        <p className="text-sm text-ink-600">The profile is removed. Their payments stay in your transactions, just without the link to this profile.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api(`/customers/${c.id}`, { method: "DELETE" });
                router.replace("/customers");
              } catch (e) {
                setError((e as Error).message);
                setDeleting(false);
                setBusy(false);
              }
            }}
          >
            Delete customer
          </Button>
        </div>
      </Modal>
    </>
  );
}

function Item({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{k}</dt>
      <dd className="mt-0.5 text-ink-900">{children}</dd>
    </div>
  );
}
