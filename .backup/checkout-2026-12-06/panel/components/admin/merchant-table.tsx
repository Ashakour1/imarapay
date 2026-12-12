"use client";

import Link from "next/link";
import { KYB, MERCHANT_STATUS, type AdminMerchantRow } from "@/lib/admin";
import { BUSINESS_TYPES, COUNTRIES, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui";
import { initials } from "@/components/dashboard-shell";

function waited(iso: string) {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 36e5));
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

export function MerchantTable({ rows, queue = false, compact = false }: { rows: AdminMerchantRow[]; queue?: boolean; compact?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left text-sm ${compact ? "min-w-[520px]" : "min-w-[760px]"}`}>
        <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
          <tr>
            <th className="px-5 py-2.5 font-medium sm:px-6">Business</th>
            {compact ? null : <th className="px-3 py-2.5 font-medium">Owner</th>}
            <th className="px-3 py-2.5 font-medium">Country</th>
            <th className="px-3 py-2.5 font-medium">Verification</th>
            {compact ? null : <th className="px-3 py-2.5 font-medium">Status</th>}
            <th className="px-5 py-2.5 text-right font-medium sm:px-6">{queue ? "Waiting" : "Joined"}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((m) => (
            <tr key={m.id} className="group hover:bg-ink-50/70">
              <td className="px-5 py-3 sm:px-6">
                <Link href={`/admin/merchants/${m.id}`} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink-100 text-[11px] font-semibold text-ink-700">{initials(m.legalName)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink-900 group-hover:text-brand-700">{m.tradingName || m.legalName}</span>
                    <span className="block truncate text-xs text-ink-500">
                      {BUSINESS_TYPES[m.businessType]} · {m.documents} doc{m.documents === 1 ? "" : "s"}
                    </span>
                  </span>
                </Link>
              </td>
              {compact ? null : (
                <td className="px-3 py-3">
                  <span className="block truncate text-ink-900">{m.ownerName ?? "—"}</span>
                  <span className="block truncate text-xs text-ink-500">{m.ownerEmail}</span>
                </td>
              )}
              <td className="px-3 py-3 whitespace-nowrap text-ink-700">{COUNTRIES[m.country] ?? m.country}</td>
              <td className="px-3 py-3">
                <Badge tone={KYB[m.kybStatus].tone}>{KYB[m.kybStatus].text}</Badge>
              </td>
              {compact ? null : (
                <td className="px-3 py-3">
                  <Badge tone={MERCHANT_STATUS[m.status].tone}>{MERCHANT_STATUS[m.status].text}</Badge>
                </td>
              )}
              <td className="px-5 py-3 text-right whitespace-nowrap text-ink-600 tabular-nums sm:px-6">
                {queue ? waited(m.updatedAt) : formatDate(m.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
