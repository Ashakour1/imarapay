"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { describeAction, useAdmin, type AdminMerchantRow, type AuditRow } from "@/lib/admin";
import { COUNTRIES, formatDate } from "@/lib/format";
import { Card, CardHeader, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { MerchantTable } from "@/components/admin/merchant-table";

export default function AdminOverviewPage() {
  const { stats } = useAdmin();
  const [queue, setQueue] = useState<AdminMerchantRow[] | null>(null);
  const [activity, setActivity] = useState<AuditRow[] | null>(null);

  useEffect(() => {
    adminApi<{ data: AdminMerchantRow[] }>("/merchants?kybStatus=submitted").then((r) => setQueue(r.data.slice(0, 5)));
    adminApi<{ data: AuditRow[] }>("/audit?limit=8").then((r) => setActivity(r.data));
  }, []);

  const tiles = stats
    ? [
        { label: "Awaiting review", value: stats.awaitingReview, href: "/admin/review", accent: stats.awaitingReview > 0 },
        { label: "Active merchants", value: stats.active, href: "/admin/merchants" },
        { label: "Not yet verified", value: stats.pending, href: "/admin/merchants" },
        { label: "Suspended", value: stats.suspended, href: "/admin/merchants" },
        { label: "Signed up this week", value: stats.newThisWeek, href: "/admin/merchants" },
        { label: "Payout accounts to check", value: stats.unverifiedPayouts, href: "/admin/merchants" },
      ]
    : [];

  return (
    <>
      <PageHeader title="Today on ImaraPay" description="What needs attention across the platform right now." />

      {!stats ? (
        <Spinner />
      ) : (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {tiles.map((t) => (
              <Link
                key={t.label}
                href={t.href}
                className={`rounded-2xl border bg-white px-4 py-4 transition-colors hover:border-ink-200 ${t.accent ? "border-amber-200 ring-1 ring-amber-100" : "border-ink-100"}`}
              >
                <p className="text-xs text-ink-500">{t.label}</p>
                <p className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${t.accent ? "text-amber-700" : "text-ink-900"}`}>{t.value}</p>
              </Link>
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <CardHeader
                title="Review queue"
                description={stats.oldestSubmission ? `Oldest submitted ${formatDate(stats.oldestSubmission, true)}` : "Nothing waiting"}
                action={
                  <Link href="/admin/review" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                    Open queue
                  </Link>
                }
              />
              {!queue ? <Spinner /> : queue.length ? <MerchantTable rows={queue} queue compact /> : <EmptyState title="Queue is clear" body="New submissions appear here, oldest first." />}
            </Card>

            <div className="grid content-start gap-6">
              <Card>
                <CardHeader title="Merchants by country" description={`${stats.total} in total`} />
                <ul className="grid gap-3 px-5 py-4 sm:px-6">
                  {stats.byCountry.map((c) => (
                    <li key={c.country} className="grid gap-1.5">
                      <span className="flex justify-between text-sm">
                        <span className="text-ink-700">{COUNTRIES[c.country] ?? c.country}</span>
                        <span className="font-medium text-ink-900 tabular-nums">{c.n}</span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-ink-100">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(c.n / Math.max(1, stats.total)) * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card>
                <CardHeader
                  title="Recent activity"
                  action={
                    <Link href="/admin/audit" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                      Audit log
                    </Link>
                  }
                />
                {!activity ? (
                  <Spinner />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {activity.map((a) => (
                      <li key={a.id} className="px-5 py-3 text-sm sm:px-6">
                        <p className="text-ink-700">
                          <span className="font-medium text-ink-900">{a.actorName ?? "System"}</span> {describeAction(a.action)}
                          {a.merchantName ? (
                            <>
                              {" · "}
                              <Link href={`/admin/merchants/${a.merchantId}`} className="text-brand-700 hover:underline">
                                {a.merchantName}
                              </Link>
                            </>
                          ) : null}
                        </p>
                        <p className="text-xs text-ink-500">{formatDate(a.createdAt, true)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
