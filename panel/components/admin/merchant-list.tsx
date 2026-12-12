"use client";

import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import type { AdminMerchantRow } from "@/lib/admin";
import { COUNTRIES } from "@/lib/format";
import { Alert, Card, EmptyState, Input, Select, Spinner } from "@/components/ui";
import { MerchantTable } from "./merchant-table";

const tabs = [
  { key: "all", label: "All", query: "" },
  { key: "review", label: "Awaiting review", query: "kybStatus=submitted" },
  { key: "active", label: "Active", query: "status=active" },
  { key: "pending", label: "Not verified", query: "status=pending" },
  { key: "rejected", label: "Rejected", query: "kybStatus=rejected" },
  { key: "suspended", label: "Suspended", query: "status=suspended" },
];

/** Search + filter list. `lockTab` pins it to one filter (used by the review queue). */
export function MerchantList({ lockTab }: { lockTab?: string }) {
  const [tab, setTab] = useState(lockTab ?? "all");
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [rows, setRows] = useState<AdminMerchantRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(tabs.find((t) => t.key === tab)?.query ?? "");
    if (q.trim()) params.set("q", q.trim());
    if (country) params.set("country", country);
    const timer = setTimeout(() => {
      adminApi<{ data: AdminMerchantRow[] }>(`/merchants?${params}`)
        .then((r) => setRows(r.data))
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
  }, [tab, q, country]);

  return (
    <div className="grid gap-4">
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex flex-wrap items-center gap-3">
        {!lockTab ? (
          <div className="flex flex-wrap gap-1 rounded-xl bg-white p-1 ring-1 ring-ink-100">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${tab === t.key ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-1 flex-wrap justify-end gap-2">
          <div className="w-full sm:w-72">
            <Input aria-label="Search merchants" placeholder="Search name, email or registration no." value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
          </div>
          <div className="w-full sm:w-44">
          <Select aria-label="Country" value={country} onChange={(e) => setCountry(e.target.value)} className="h-9">
            <option value="">All countries</option>
            {Object.entries(COUNTRIES).map(([c, n]) => (
              <option key={c} value={c}>
                {n}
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
          <EmptyState
            title={lockTab ? "Queue is clear" : "No merchants match"}
            body={lockTab ? "Businesses appear here when they submit their documents, oldest first." : "Try a different search or filter."}
          />
        ) : (
          <MerchantTable rows={rows} queue={tab === "review"} />
        )}
      </Card>
    </div>
  );
}
