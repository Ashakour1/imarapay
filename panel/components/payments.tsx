"use client";

import Image from "next/image";
import Link from "next/link";
import { formatMoney, INTEGRATIONS, methodInfo, STATUS, type Transaction, type TxnStatus } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { Badge } from "./ui";

export function MethodMark({ method, size = "md" }: { method: string; size?: "sm" | "md" }) {
  const m = methodInfo(method);
  const box = size === "sm" ? "h-7 w-9" : "h-9 w-12";
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-white ring-1 ring-ink-100 ${box}`}>
      {m.logo ? (
        <Image src={m.logo} alt="" width={72} height={40} className="h-4 w-auto max-w-[80%] object-contain" style={{ width: "auto" }} />
      ) : (
        <span className="text-[10px] font-bold tracking-tight text-navy-800">{m.label.slice(0, 4).toUpperCase()}</span>
      )}
    </span>
  );
}

export function StatusBadge({ status }: { status: TxnStatus }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone}>
      {status === "pending" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" /> : null}
      {s.label}
    </Badge>
  );
}

/** Which integration option a payment came through: API or Hosted checkout. */
export function IntegrationBadge({ integration }: { integration: string | null }) {
  if (!integration) return <span className="text-ink-300">—</span>;
  return <Badge tone={integration === "api" ? "blue" : "gray"}>{INTEGRATIONS[integration]?.short ?? integration}</Badge>;
}

/** Shared table for the merchant dashboard and the admin. */
export function TransactionTable({ rows, hrefBase, showMerchant = false }: { rows: Transaction[]; hrefBase: string; showMerchant?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="border-b border-ink-100 text-xs text-ink-500">
          <tr>
            <th className="px-5 py-2.5 font-medium sm:px-6">Amount</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 font-medium">Method</th>
            <th className="px-3 py-2.5 font-medium">Integration</th>
            {showMerchant ? <th className="px-3 py-2.5 font-medium">Merchant</th> : <th className="px-3 py-2.5 font-medium">Customer</th>}
            <th className="px-3 py-2.5 font-medium">Reference</th>
            <th className="px-5 py-2.5 text-right font-medium sm:px-6">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((t) => (
            <tr key={t.id} className="group relative hover:bg-ink-50/70">
              <td className="px-5 py-3 sm:px-6">
                <Link href={`${hrefBase}/${t.id}`} className="font-semibold text-ink-900 tabular-nums after:absolute after:inset-0 group-hover:text-navy-700">
                  {formatMoney(t.amount, t.currency)}
                </Link>
                <span className="ml-1.5 text-xs text-ink-400">{t.currency}</span>
              </td>
              <td className="px-3 py-3">
                <StatusBadge status={t.status} />
              </td>
              <td className="px-3 py-3">
                <span className="flex items-center gap-2">
                  <MethodMark method={t.method} size="sm" />
                  <span className="text-ink-700">{methodInfo(t.method).label}</span>
                </span>
              </td>
              <td className="px-3 py-3">
                <IntegrationBadge integration={t.integration} />
              </td>
              <td className="px-3 py-3 text-ink-600">
                {showMerchant ? <span className="truncate">{t.merchant?.name}</span> : <span className="font-mono text-xs">{t.customer.phone}</span>}
              </td>
              <td className="max-w-40 truncate px-3 py-3 text-ink-600">{t.reference ?? <span className="text-ink-300">—</span>}</td>
              <td className="px-5 py-3 text-right whitespace-nowrap text-ink-500 tabular-nums sm:px-6">{formatDate(t.createdAt, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
