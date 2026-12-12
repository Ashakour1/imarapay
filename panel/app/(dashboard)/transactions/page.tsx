"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { INTEGRATIONS, METHODS, type Method, type Transaction } from "@/lib/money";
import { Alert, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "@/components/ui";
import { TransactionTable } from "@/components/payments";

const tabs = [
  { key: "", label: "All" },
  { key: "succeeded", label: "Succeeded" },
  { key: "pending", label: "Pending" },
  { key: "failed", label: "Failed" },
  { key: "refunded", label: "Refunded" },
];

type Page = { data: Transaction[]; hasMore: boolean };

export default function TransactionsPage() {
  const { mode } = useMode();
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [integration, setIntegration] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);

  const query = (extra = "") => {
    const p = new URLSearchParams({ mode, limit: "25" });
    if (status) p.set("status", status);
    if (method) p.set("method", method);
    if (integration) p.set("integration", integration);
    if (q.trim()) p.set("q", q.trim());
    return `/transactions?${p}${extra}`;
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      api<Page>(query())
        .then((r) => {
          setRows(r.data);
          setHasMore(r.hasMore);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, method, integration, q]);

  // While anything is pending, refresh every 3 seconds so customers' PIN confirmations show up.
  const anyPending = rows?.some((r) => r.status === "pending");
  useEffect(() => {
    if (!anyPending) return;
    const timer = setInterval(() => {
      api<Page>(query()).then((r) => setRows(r.data)).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyPending, mode, status, method, integration, q]);

  async function loadMore() {
    if (!rows?.length) return;
    setLoadingMore(true);
    const r = await api<Page>(query(`&starting_after=${rows[rows.length - 1].id}`));
    setRows([...rows, ...r.data]);
    setHasMore(r.hasMore);
    setLoadingMore(false);
  }

  const filtered = Boolean(status || method || integration || q.trim());

  return (
    <>
      <PageHeader
        title="Transactions"
        description={mode === "test" ? "Sandbox payments made with your test key." : "Every payment your customers made."}
      />

      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-xl bg-ink-50 p-1 ring-1 ring-ink-100">
            {tabs.map((t) => (
              <button
                key={t.key || "all"}
                onClick={() => setStatus(t.key)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${status === t.key ? "bg-white text-navy-900 shadow-sm" : "text-ink-600 hover:text-ink-900"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-1 flex-wrap justify-end gap-2">
            <div className="w-full sm:w-72">
              <Input aria-label="Search transactions" placeholder="Transaction ID, reference or phone" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
            </div>
            <div className="w-full sm:w-40">
              <Select aria-label="Method" value={method} onChange={(e) => setMethod(e.target.value)} className="h-9">
                <option value="">All methods</option>
                {(Object.keys(METHODS) as Method[])
                  .filter((m) => m !== "card")
                  .map((m) => (
                    <option key={m} value={m}>
                      {METHODS[m].label}
                    </option>
                  ))}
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
          </div>
        </div>

        <Card>
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            filtered ? (
              <EmptyState title="No transactions match" body="Try another filter or search." />
            ) : mode === "test" ? (
              <EmptyState
                title="No test payments yet"
                body="Send a payment with your test key: POST /v1/payments."
              />
            ) : (
              <EmptyState title="No live payments yet" body="Once your integration uses a live key, real payments appear here." />
            )
          ) : (
            <TransactionTable rows={rows} hrefBase="/transactions" />
          )}
        </Card>
        {hasMore ? (
          <div className="flex justify-center">
            <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
              Load more
            </Button>
          </div>
        ) : null}
      </div>

    </>
  );
}
