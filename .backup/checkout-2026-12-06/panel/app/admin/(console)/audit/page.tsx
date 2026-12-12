"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { describeAction, type AuditRow } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Button, Card, PageHeader, Spinner } from "@/components/ui";

const actorTone = { user: "amber", merchant_user: "green", api_key: "blue", system: "gray" } as const;
const actorLabel = { user: "Staff", merchant_user: "Merchant", api_key: "API key", system: "System" } as const;

export default function AuditPage() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    adminApi<{ data: AuditRow[] }>("/audit?limit=50")
      .then((r) => {
        setRows(r.data);
        setMore(r.data.length === 50);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function loadMore() {
    if (!rows?.length) return;
    setLoadingMore(true);
    const r = await adminApi<{ data: AuditRow[] }>(`/audit?limit=50&before=${rows[rows.length - 1].id}`);
    setRows([...rows, ...r.data]);
    setMore(r.data.length === 50);
    setLoadingMore(false);
  }

  return (
    <>
      <PageHeader title="Audit log" description="Every merchant and staff action, newest first. Entries can't be edited or deleted." />
      {error ? <Alert>{error}</Alert> : null}
      <Card>
        {!rows ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium sm:px-6">When</th>
                  <th className="px-3 py-2.5 font-medium">Who</th>
                  <th className="px-3 py-2.5 font-medium">What</th>
                  <th className="px-3 py-2.5 font-medium">Merchant</th>
                  <th className="px-5 py-2.5 font-medium sm:px-6">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-ink-600 tabular-nums sm:px-6">{formatDate(a.createdAt, true)}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-2">
                        <Badge tone={actorTone[a.actorType]}>{actorLabel[a.actorType]}</Badge>
                        <span className="truncate text-ink-900">{a.actorName ?? "—"}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink-700">
                      {describeAction(a.action)}
                      {typeof a.details?.note === "string" || typeof a.details?.reason === "string" ? (
                        <span className="block text-xs text-ink-500">“{String(a.details.note ?? a.details.reason)}”</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      {a.merchantId ? (
                        <Link href={`/admin/merchants/${a.merchantId}`} className="text-brand-700 hover:underline">
                          {a.merchantName}
                        </Link>
                      ) : (
                        <span className="text-ink-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-500 sm:px-6">{a.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {more && rows?.length ? (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
            Load older entries
          </Button>
        </div>
      ) : null}
    </>
  );
}
