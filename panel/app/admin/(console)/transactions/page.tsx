"use client";

import { useEffect, useState } from "react";
import { adminApi, adminDownload } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { INTEGRATIONS, type Transaction } from "@/lib/money";
import { Alert, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "@/components/ui";
import { TransactionTable } from "@/components/payments";

type Page = { data: Transaction[]; hasMore: boolean };

export default function AdminTransactionsPage() {
  const { me } = useAdmin();
  const [exporting, setExporting] = useState(false);
  const [mode, setMode] = useState("live");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [integration, setIntegration] = useState("");
  const [error, setError] = useState("");

  const query = (extra = "") => {
    const p = new URLSearchParams({ limit: "50" });
    if (mode) p.set("mode", mode);
    if (status) p.set("status", status);
    if (integration) p.set("integration", integration);
    if (q.trim()) p.set("q", q.trim());
    return `/transactions?${p}${extra}`;
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      adminApi<Page>(query())
        .then((r) => {
          setRows(r.data);
          setHasMore(r.hasMore);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, integration, q]);

  async function more() {
    if (!rows?.length) return;
    const r = await adminApi<Page>(query(`&starting_after=${rows[rows.length - 1].id}`));
    setRows([...rows, ...r.data]);
    setHasMore(r.hasMore);
  }

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Payments across every merchant. Search by transaction ID, reference, phone or merchant name."
        action={
          can(me.role, "finance") ? (
            <Button
              variant="secondary"
              loading={exporting}
              onClick={async () => {
                setExporting(true);
                const p = new URLSearchParams({ mode });
                if (status) p.set("status", status);
                await adminDownload(`/exports/transactions?${p}`).catch((e) => setError(e.message));
                setExporting(false);
              }}
            >
              Export CSV
            </Button>
          ) : null
        }
      />
      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <div className="w-full sm:w-72">
            <Input aria-label="Search" placeholder="ID, reference, phone or merchant" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
          </div>
          <div className="w-full sm:w-40">
            <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9">
              <option value="">All statuses</option>
              <option value="succeeded">Succeeded</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
              <option value="refunded">Refunded</option>
              <option value="partially_refunded">Partly refunded</option>
            </Select>
          </div>
          <div className="w-full sm:w-44">
            <Select aria-label="Integration" value={integration} onChange={(e) => setIntegration(e.target.value)} className="h-9">
              <option value="">All integrations</option>
              {Object.entries(INTEGRATIONS).map(([key, o]) => (
                <option key={key} value={key}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-full sm:w-36">
            <Select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)} className="h-9">
              <option value="live">Live only</option>
              <option value="test">Test only</option>
              <option value="">Test and live</option>
            </Select>
          </div>
        </div>
        <Card>
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState title="No transactions" body={mode === "live" ? "No live payments yet. Switch to test to see sandbox activity." : "Nothing matches these filters."} />
          ) : (
            <TransactionTable rows={rows} hrefBase="/admin/transactions" showMerchant />
          )}
        </Card>
        {hasMore ? (
          <div className="flex justify-center">
            <Button variant="secondary" onClick={more}>
              Load more
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
