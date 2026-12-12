"use client";

import Link from "next/link";
import { FLAGS } from "@/lib/risk";
import { useState, type FormEvent, type ReactNode } from "react";
import { formatMoney, INTEGRATIONS, methodInfo, toMinor, type PaymentLog, type PaymentTry, type TransactionDetail } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal } from "./ui";
import { MethodMark, StatusBadge } from "./payments";

const ACCOUNT_LABEL: Record<string, string> = {
  merchant_balance: "Merchant balance",
  provider_clearing: "Operator clearing",
  fees_revenue: "ImaraPay fees",
  provider_commissions: "Operator commission",
};

function Row({ k, children, mono }: { k: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-ink-500">{k}</dt>
      <dd className={`min-w-0 truncate text-right text-ink-900 ${mono ? "font-mono text-xs leading-5" : ""}`}>{children}</dd>
    </div>
  );
}

function CopyId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true)).catch(() => {})}
      className="inline-flex items-center gap-1.5 rounded-md bg-ink-50 px-2 py-1 font-mono text-xs text-ink-700 hover:bg-ink-100"
      title="Copy"
    >
      {value}
      <span className="font-sans text-[11px] text-navy-700">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** Full view of one transaction. `onRefund` is passed only where refunds are allowed (merchant owners/admins). */
export function TransactionView({
  t,
  backHref,
  backLabel,
  onRefund,
  merchantHref,
  refundNeedsReason = false,
}: {
  t: TransactionDetail;
  backHref: string;
  backLabel: string;
  onRefund?: (amount: number | undefined, reason: string) => Promise<void>;
  merchantHref?: string;
  refundNeedsReason?: boolean;
}) {
  const [refunding, setRefunding] = useState(false);
  const refundable = t.amount - t.amountRefunded;
  const canRefund = onRefund && (t.status === "succeeded" || t.status === "partially_refunded") && refundable > 0;

  const timeline = [
    { label: "Payment created", at: t.createdAt, done: true, note: t.source === "checkout" ? "On the hosted checkout page" : t.source === "api" ? "Through the API" : "From the dashboard" },
    { label: `PIN prompt sent to ${t.customer.phone ?? "customer"}`, at: t.attempts.find((a) => a.action === "initiate")?.createdAt ?? t.createdAt, done: t.status !== "created" },
    t.status === "pending"
      ? { label: "Waiting for the customer to confirm", at: null, done: false, note: `Expires ${formatDate(t.expiresAt, true)}` }
      : t.status === "failed" || t.status === "expired"
        ? { label: t.status === "expired" ? "Expired" : "Failed", at: null, done: true, bad: true, note: t.failure?.message }
        : { label: "Customer confirmed, payment succeeded", at: t.succeededAt, done: true },
    ...t.refunds
      .filter((r) => r.status !== "rejected")
      .map((r) => ({
        label: r.status === "succeeded" ? `Refunded ${formatMoney(r.amount, t.currency)}` : r.status === "failed" ? `Refund of ${formatMoney(r.amount, t.currency)} failed` : `Refund of ${formatMoney(r.amount, t.currency)} waiting for approval`,
        at: r.createdAt,
        done: r.status === "succeeded",
        bad: r.status === "failed",
        note: r.reason ?? undefined,
      })),
  ];

  return (
    <>
      <Link href={backHref} className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
        {backLabel}
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <MethodMark method={t.method} />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-semibold tracking-tight text-navy-900 tabular-nums">{formatMoney(t.amount, t.currency)}</h1>
              <StatusBadge status={t.status} />
              {t.mode === "test" ? <Badge tone="amber">Test</Badge> : null}
              {t.tries.length > 1 ? <Badge tone="blue">{`Attempt ${t.tries.find((x) => x.id === t.id)?.number} of ${t.tries.length}`}</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-ink-500">
              {methodInfo(t.method).label} · {t.customer.phone} · {formatDate(t.createdAt, true)}
            </p>
          </div>
        </div>
        {canRefund ? (
          <Button variant="secondary" onClick={() => setRefunding(true)}>
            Refund
          </Button>
        ) : null}
      </div>

      {t.failure ? (
        <div className="mb-6">
          <Alert tone={t.status === "expired" ? "amber" : "red"}>
            <span className="font-medium">{t.failure.code.replaceAll("_", " ")}:</span> {t.failure.message}
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title="Timeline" />
            <ol className="px-5 py-4 sm:px-6">
              {timeline.map((s, i) => (
                <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < timeline.length - 1 ? <span className="absolute top-5 left-[7px] h-[calc(100%-12px)] w-px bg-ink-100" /> : null}
                  <span
                    className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${
                      "bad" in s && s.bad ? "border-red-500 bg-red-50" : s.done ? "border-brand-500 bg-brand-500" : "animate-pulse border-amber-400 bg-amber-50"
                    }`}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium text-ink-900">{s.label}</span>
                    {"note" in s && s.note ? <span className="block text-ink-500">{s.note}</span> : null}
                    {s.at ? <span className="block text-xs text-ink-400">{formatDate(s.at, true)}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          {t.ledger.length ? (
            <Card>
              <CardHeader title="Ledger entries" description="Double-entry: every movement sums to zero." />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="border-b border-ink-100 text-xs text-ink-500">
                    <tr>
                      <th className="px-5 py-2 font-medium sm:px-6">Account</th>
                      <th className="px-3 py-2 font-medium">Entry</th>
                      <th className="px-3 py-2 text-right font-medium">Debit</th>
                      <th className="px-5 py-2 text-right font-medium sm:px-6">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100 tabular-nums">
                    {t.ledger.map((l, i) => (
                      <tr key={i}>
                        <td className="px-5 py-2.5 text-ink-800 sm:px-6">
                          {ACCOUNT_LABEL[l.type] ?? l.type}
                          {l.provider ? <span className="text-ink-400"> · {l.provider}</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-ink-500">{l.kind}</td>
                        <td className="px-3 py-2.5 text-right text-ink-900">{l.amount > 0 ? formatMoney(l.amount, l.currency) : ""}</td>
                        <td className="px-5 py-2.5 text-right text-ink-900 sm:px-6">{l.amount < 0 ? formatMoney(-l.amount, l.currency) : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          {t.tries.length > 1 ? <PaymentAttempts tries={t.tries} currentId={t.id} hrefBase={backHref} /> : null}

          <PaymentLogCard logs={t.logs} raw={Boolean(t.internal)} />
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title="Money" />
            <dl className="divide-y divide-ink-100 px-5 text-sm tabular-nums sm:px-6">
              <Row k="Amount">{formatMoney(t.amount, t.currency)}</Row>
              <Row k="ImaraPay fee">{t.fee ? `− ${formatMoney(t.fee, t.currency)}` : formatMoney(0, t.currency)}</Row>
              <div className="flex justify-between gap-4 py-2.5 font-semibold text-ink-900">
                <dt>{t.internal ? "Net to merchant" : "Net to you"}</dt>
                <dd>{formatMoney(t.net, t.currency)}</dd>
              </div>
              {t.amountRefunded ? <Row k="Refunded">{`− ${formatMoney(t.amountRefunded, t.currency)}`}</Row> : null}
            </dl>
            {t.internal ? (
              <dl className="divide-y divide-ink-100 border-t border-dashed border-ink-200 bg-ink-50/60 px-5 text-sm tabular-nums sm:px-6">
                <p className="pt-3 text-[11px] font-semibold tracking-wider text-ink-500 uppercase">ImaraPay only</p>
                <Row k="Operator commission">{`− ${formatMoney(t.internal.providerCost, t.currency)}`}</Row>
                <div className="flex justify-between gap-4 py-2.5 font-semibold">
                  <dt className="text-ink-900">Our profit</dt>
                  <dd className={t.internal.profit >= 0 ? "text-brand-700" : "text-red-700"}>{formatMoney(t.internal.profit, t.currency)}</dd>
                </div>
              </dl>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Details" />
            <dl className="divide-y divide-ink-100 px-5 text-sm sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-500">ID</dt>
                <dd>
                  <CopyId value={t.id} />
                </dd>
              </div>
              {merchantHref ? (
                <Row k="Merchant">
                  <Link href={merchantHref} className="text-navy-700 hover:underline">
                    {t.merchant.name}
                  </Link>
                </Row>
              ) : null}
              <Row k="Reference">{t.reference ?? "—"}</Row>
              <Row k="Description">{t.description ?? "—"}</Row>
              <Row k="Method">{methodInfo(t.method).label}</Row>
              <Row k="Customer" mono>
                {t.customer.id && !merchantHref ? (
                  <Link href={`/customers/${t.customer.id}`} className="text-navy-700 hover:underline">
                    {t.customer.phone ?? t.customer.id}
                  </Link>
                ) : (
                  (t.customer.phone ?? "—")
                )}
              </Row>
              {t.riskFlags?.length ? <Row k="Risk flags">{t.riskFlags.map((r) => FLAGS[r]?.label ?? r).join(", ")}</Row> : null}
              <Row k="Operator ref" mono>
                {t.providerReference ?? "—"}
              </Row>
              <Row k="Integration">{t.integration ? (INTEGRATIONS[t.integration]?.label ?? t.integration) : "—"}</Row>
              {Object.entries(t.metadata).map(([k, v]) => (
                <Row key={k} k={`metadata.${k}`} mono>
                  {v}
                </Row>
              ))}
            </dl>
          </Card>
        </div>
      </div>

      {onRefund ? (
        <RefundModal open={refunding} t={t} refundable={refundable} needsReason={refundNeedsReason} onClose={() => setRefunding(false)} onSubmit={async (a, r) => { await onRefund(a, r); setRefunding(false); }} />
      ) : null}
    </>
  );
}

function RefundModal({
  open,
  t,
  refundable,
  needsReason,
  onClose,
  onSubmit,
}: {
  open: boolean;
  t: TransactionDetail;
  refundable: number;
  needsReason: boolean;
  onClose: () => void;
  onSubmit: (amount: number | undefined, reason: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const raw = String(f.get("amount") ?? "").trim();
    const amount = raw ? toMinor(raw, t.currency) : undefined;
    if (raw && !amount) return setError("Enter a valid amount.");
    setBusy(true);
    setError("");
    try {
      await onSubmit(amount ?? undefined, String(f.get("reason") ?? ""));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Refund payment" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <p className="text-sm text-ink-600">
          The money goes back to {t.customer.phone} from {needsReason ? "the business's" : "your"} ImaraPay balance. The original fee isn&apos;t returned.
          {needsReason ? " Above the approval limit, a second staff member must approve it first." : ""}
        </p>
        <Field label="Amount" hint={`Leave empty to refund everything left: ${formatMoney(refundable, t.currency)}.`}>
          {(id) => <Input id={id} name="amount" inputMode="decimal" placeholder={formatMoney(refundable, t.currency)} />}
        </Field>
        <Field label={needsReason ? "Reason" : "Reason (optional)"}>
          {(id) => <Input id={id} name="reason" maxLength={200} placeholder="Item returned" required={needsReason} minLength={needsReason ? 3 : undefined} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Refund
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const ATTEMPT_REASON: Record<string, string> = {
  insufficient_funds: "Not enough money",
  customer_cancelled: "Customer cancelled",
  expired: "No answer in time",
  declined: "Declined",
  gateway_error: "Gateway error",
};

/** Every try the customer made on the same checkout page, oldest first. */
function PaymentAttempts({ tries, currentId, hrefBase }: { tries: PaymentTry[]; currentId: string; hrefBase: string }) {
  const paid = tries.find((x) => x.status === "succeeded");
  return (
    <Card>
      <CardHeader
        title="Payment attempts"
        description={`The customer tried ${tries.length} times on this checkout${paid ? `, and paid on try ${paid.number}` : ""}.`}
      />
      <ol className="divide-y divide-ink-100">
        {tries.map((x) => {
          const current = x.id === currentId;
          const row = (
            <>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums ${current ? "bg-navy-800 text-white" : "bg-ink-100 text-ink-600"}`}>{x.number}</span>
              <MethodMark method={x.method} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium text-ink-900">
                  {methodInfo(x.method).label}
                  <span className="font-normal text-ink-500">{x.card ? `${x.card.brand} •••• ${x.card.last4}` : x.customerPhone}</span>
                  {current ? <span className="rounded-full bg-navy-50 px-1.5 py-px text-[11px] font-medium text-navy-700">This payment</span> : null}
                </span>
                <span className="block truncate text-xs text-ink-500">
                  {formatDate(x.createdAt, true)}
                  {x.failure ? ` · ${ATTEMPT_REASON[x.failure.code] ?? x.failure.message}` : ""}
                </span>
              </span>
              <StatusBadge status={x.status} />
            </>
          );
          return (
            <li key={x.id}>
              {current ? (
                <div className="flex items-center gap-3 bg-navy-50/30 px-5 py-3 text-sm sm:px-6">{row}</div>
              ) : (
                <Link href={`${hrefBase}/${x.id}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-ink-50/70 sm:px-6">
                  {row}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

const LOG_TITLE: Record<string, string> = {
  created: "Payment created",
  initiate: "Sent to the gateway",
  status_check: "Status check",
  callback: "Webhook from the gateway",
  refund: "Refund sent",
  succeeded: "Payment succeeded",
  failed: "Payment failed",
  expired: "Payment expired",
  cancelled: "Payment cancelled",
};
const STAFF_TITLE: Record<string, string> = {
  "transaction.cancelled": "Cancelled",
  "refund.created": "Refunded",
  "refund.requested": "Refund asked for",
  "refund.approved": "Refund approved",
  "refund.rejected": "Refund rejected",
};
const END = ["succeeded", "failed", "expired", "cancelled"];

const outcomeTone = (o: string) =>
  o === "succeeded" ? "green" : o === "failed" || o === "amount_mismatch" ? "red" : o === "expired" ? "amber" : o === "sent" ? "blue" : "gray";

/** Everything that happened to the payment. Staff can open each gateway call to see the raw request and response. */
function PaymentLogCard({ logs, raw }: { logs: PaymentLog[]; raw: boolean }) {
  return (
    <Card>
      <CardHeader
        title="Payment log"
        description={raw ? "Every step, with the raw calls to and from the gateway." : "Every step ImaraPay and the gateway took for this payment."}
      />
      <ol className="px-5 py-4 sm:px-6">
        {logs.map((l, i) => {
          const end = END.includes(l.event);
          const staff = l.event === "staff";
          const ignored = l.outcome.startsWith("ignored:");
          const dot = end
            ? l.event === "succeeded"
              ? "bg-brand-500 ring-brand-100"
              : l.event === "expired"
                ? "bg-amber-400 ring-amber-100"
                : "bg-red-500 ring-red-100"
            : staff
              ? "bg-violet-500 ring-violet-100"
              : "bg-ink-300 ring-ink-100";
          const title = staff ? `${STAFF_TITLE[l.outcome] ?? l.outcome.replace("transaction.", "").replaceAll("_", " ")} by ${l.by}` : (LOG_TITLE[l.event] ?? l.event);
          const hasRaw = raw && (hasData(l.request) || hasData(l.response));
          return (
            <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
              {i < logs.length - 1 ? <span className="absolute top-4 bottom-0 left-[5px] w-px bg-ink-100" aria-hidden="true" /> : null}
              <span className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ${dot}`} />
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={`font-medium ${end ? "text-ink-900" : "text-ink-800"}`}>{title}</span>
                  {!end && !staff && l.event !== "created" ? <Badge tone={outcomeTone(ignored ? "ignored" : l.outcome)}>{ignored ? "ignored (already final)" : l.outcome.replaceAll("_", " ")}</Badge> : null}
                  {l.durationMs ? <span className="text-xs text-ink-400 tabular-nums">{l.durationMs} ms</span> : null}
                  <span className="ml-auto text-xs text-ink-400 tabular-nums">{formatDate(l.at, true)}</span>
                </div>
                {l.note ? <p className="mt-0.5 text-ink-500">{l.note}</p> : null}
                {hasRaw ? (
                  <details className="group mt-2 rounded-lg border border-ink-100 bg-ink-50/60 open:bg-white">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-600 hover:text-ink-900">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                      Request and response
                    </summary>
                    <div className="grid gap-3 border-t border-ink-100 p-3 xl:grid-cols-2">
                      {hasData(l.request) ? <RawJson label="Request" value={l.request} /> : null}
                      {hasData(l.response) ? <RawJson label="Response" value={l.response} /> : null}
                    </div>
                  </details>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

const hasData = (v: unknown) => v !== undefined && v !== null && !(typeof v === "object" && Object.keys(v as object).length === 0);

function RawJson({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold tracking-wider text-ink-500 uppercase">{label}</p>
      <pre className="max-h-64 overflow-auto rounded-md bg-navy-950 p-3 font-mono text-[11px] leading-relaxed text-ink-100">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
