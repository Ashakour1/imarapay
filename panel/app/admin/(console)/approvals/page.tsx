"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { formatDate, timeAgo } from "@/lib/format";
import { formatMoney, methodInfo } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PageHeader, Spinner, type Tone } from "@/components/ui";

type Row = {
  kind: "refund" | "adjustment";
  id: string;
  mode: "test" | "live";
  amount: number;
  currency: string;
  reason: string;
  status: "pending_approval" | "succeeded" | "failed" | "rejected" | "applied";
  requestedBy: string | null;
  requestedById: string | null;
  approvedBy: string | null;
  createdAt: string;
  decidedAt: string | null;
  failureMessage?: string | null;
  manual?: boolean;
  transactionId?: string;
  merchant: { id: string; name: string };
  payment?: { amount: number; method: string; phone: string | null };
};

const RESULT: Record<Row["status"], { label: string; tone: Tone }> = {
  pending_approval: { label: "Waiting", tone: "amber" },
  succeeded: { label: "Refunded", tone: "green" },
  applied: { label: "Applied", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  rejected: { label: "Rejected", tone: "gray" },
};

/** What the request is, in one line. */
const what = (r: Row) =>
  r.kind === "refund"
    ? `Refund ${formatMoney(r.amount, r.currency)} of a ${formatMoney(r.payment!.amount, r.currency)} ${methodInfo(r.payment!.method).label} payment`
    : `${r.amount > 0 ? "Add" : "Take"} ${formatMoney(Math.abs(r.amount), r.currency)} ${r.amount > 0 ? "to" : "from"} the ${r.mode} balance`;

export default function ApprovalsPage() {
  const { me, refreshStats } = useAdmin();
  const [data, setData] = useState<{ waiting: Row[]; done: Row[] } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => adminApi<{ waiting: Row[]; done: Row[] }>("/approvals").then(setData), []);
  useEffect(() => {
    adminApi<{ waiting: Row[]; done: Row[] }>("/approvals")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const decide = async (r: Row, approve: boolean) => {
    setBusy(`${r.id}:${approve}`);
    setError("");
    setNotice("");
    try {
      const done = await adminApi<Row>(`/approvals/${r.kind}/${r.id}`, { method: "POST", body: { approve } });
      await Promise.all([load(), refreshStats()]);
      setNotice(!approve ? "Rejected. Nothing changed." : done.status === "failed" ? `The refund failed: ${done.failureMessage}` : r.kind === "refund" ? "Approved and refunded." : "Approved. The balance changed.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const link = (r: Row) => (r.kind === "refund" ? `/admin/transactions/${r.transactionId}` : `/admin/merchants/${r.merchant.id}`);

  return (
    <>
      <PageHeader title="Approvals" description="Refunds and balance changes above the limit in Settings › Payments wait here until a second staff member approves them. Nobody can approve their own." />

      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="green">{notice}</Alert> : null}

        <Card>
          <CardHeader title="Waiting for approval" description={data ? `${data.waiting.length} waiting` : undefined} />
          {!data ? (
            <Spinner />
          ) : data.waiting.length === 0 ? (
            <EmptyState title="Nothing waiting" body="When someone asks for a large refund or balance change, it shows up here." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {data.waiting.map((r) => {
                const mine = r.requestedById === me.id;
                return (
                  <li key={r.id} className="grid gap-3 px-5 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge tone={r.kind === "refund" ? "blue" : "amber"}>{r.kind === "refund" ? "Refund" : "Balance change"}</Badge>
                        {r.mode === "test" ? <Badge>Test</Badge> : null}
                        <Link href={link(r)} className="text-sm font-semibold text-ink-900 hover:text-navy-700">
                          {what(r)}
                        </Link>
                      </p>
                      <p className="mt-1 text-sm text-ink-600">
                        <Link href={`/admin/merchants/${r.merchant.id}`} className="font-medium hover:text-navy-700">
                          {r.merchant.name}
                        </Link>{" "}
                        · “{r.reason}”
                      </p>
                      <p className="mt-0.5 text-xs text-ink-400">
                        Asked by {mine ? "you" : r.requestedBy} {timeAgo(r.createdAt)}
                      </p>
                    </div>
                    {mine ? (
                      <p className="text-xs text-ink-500">Another staff member must approve this.</p>
                    ) : (
                      <div className="flex gap-2">
                        <Button variant="secondary" size="sm" loading={busy === `${r.id}:false`} onClick={() => decide(r, false)}>
                          Reject
                        </Button>
                        <Button size="sm" loading={busy === `${r.id}:true`} onClick={() => decide(r, true)}>
                          Approve
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {data?.done.length ? (
          <Card>
            <CardHeader title="Recently done" description="Refunds and balance changes, with who asked and who approved." />
            <ul className="divide-y divide-ink-100">
              {data.done.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm sm:px-6">
                  <Badge tone={RESULT[r.status].tone}>{RESULT[r.status].label}</Badge>
                  <span className="min-w-0 flex-1">
                    <Link href={link(r)} className="block truncate font-medium text-ink-900 hover:text-navy-700">
                      {what(r)} · {r.merchant.name}
                    </Link>
                    <span className="block truncate text-xs text-ink-500">
                      “{r.reason}” · asked by {r.requestedBy}
                      {r.approvedBy ? ` · ${r.status === "rejected" ? "rejected" : "approved"} by ${r.approvedBy}` : " · under the limit, no second approval needed"}
                      {r.manual ? " · sent back by hand at the operator" : ""}
                      {r.failureMessage ? ` · ${r.failureMessage}` : ""}
                    </span>
                  </span>
                  <span className="text-xs text-ink-400">{formatDate(r.decidedAt ?? r.createdAt, true)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </>
  );
}
