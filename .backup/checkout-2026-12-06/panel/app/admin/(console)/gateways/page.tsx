"use client";

import Link from "next/link";
import { useAdmin } from "@/lib/admin";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { COUNTRIES } from "@/lib/format";
import { GATEWAY_STATUS, pct, type GatewayRow } from "@/lib/gateways";
import { Alert, Badge, Card, PageHeader, Select, Spinner } from "@/components/ui";
import { ButtonLink } from "@/components/admin/page-parts";
import { GatewayLogo } from "@/components/gateway-logo";

export default function GatewaysPage() {
  const [mode, setMode] = useState<"live" | "test">("live");
  const [rows, setRows] = useState<GatewayRow[] | null>(null);
  const [error, setError] = useState("");
  const { me } = useAdmin();

  useEffect(() => {
    adminApi<{ data: GatewayRow[] }>(`/gateways?mode=${mode}`)
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  }, [mode]);

  return (
    <>
      <PageHeader
        title="Gateways"
        description="Every payment method ImaraPay offers, the operator behind it, and what they charge us."
        action={
          <div className="flex gap-2">
          {me.role === "super_admin" ? <ButtonLink href="/admin/gateways/new">Add gateway</ButtonLink> : null}
          <div className="w-44">
            <Select aria-label="Stats for" value={mode} onChange={(e) => setMode(e.target.value as "live" | "test")} className="h-9">
              <option value="live">Live stats</option>
              <option value="test">Test stats</option>
            </Select>
          </div>
          </div>
        }
      />
      {error ? <Alert>{error}</Alert> : null}
      <Card>
        {!rows ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium sm:px-6">Gateway</th>
                  <th className="px-3 py-2.5 font-medium">Currencies</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Test</th>
                  <th className="px-3 py-2.5 font-medium">Live</th>
                  <th className="px-3 py-2.5 font-medium">Operator commission</th>
                  <th className="px-3 py-2.5 text-right font-medium">Payments, 30d</th>
                  <th className="px-5 py-2.5 text-right font-medium sm:px-6">Success</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((g) => (
                  <tr key={g.code} className="group relative hover:bg-ink-50/70">
                    <td className="px-5 py-3 sm:px-6">
                      <span className="flex items-center gap-3">
                        <GatewayLogo name={g.name} logo={g.logo} />
                        <span className="min-w-0">
                          <Link href={`/admin/gateways/${g.code}`} className="block font-semibold text-ink-900 after:absolute after:inset-0 group-hover:text-navy-700">
                            {g.name}
                          </Link>
                          <span className="block truncate text-xs text-ink-500">
                            {g.operator} · {COUNTRIES[g.country] ?? g.country}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex flex-wrap gap-1">
                        {g.currencies.map((c) => (
                          <Badge key={c}>{c}</Badge>
                        ))}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={GATEWAY_STATUS[g.status].tone}>{GATEWAY_STATUS[g.status].label}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <OnOff on={g.testEnabled} />
                    </td>
                    <td className="px-3 py-3">
                      <OnOff on={g.liveEnabled} />
                      {g.liveEnabled && !g.configuredModes.includes("live") ? <span className="ml-1 text-xs text-amber-700">no credentials</span> : null}
                    </td>
                    <td className="px-3 py-3 text-ink-800 tabular-nums">{g.commission ? pct(g.commission.percentBps) : <span className="text-ink-400">Not set</span>}</td>
                    <td className="px-3 py-3 text-right text-ink-800 tabular-nums">{g.txn30d}</td>
                    <td className="px-5 py-3 text-right text-ink-800 tabular-nums sm:px-6">
                      {g.successRate30d === null ? <span className="text-ink-400">—</span> : `${Math.round(g.successRate30d * 100)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-4 text-sm text-ink-500">
        What ImaraPay charges merchants is set separately in fee rules. Profit per payment is that fee minus the operator&apos;s commission. See{" "}
        <Link href="/admin/revenue" className="font-medium text-navy-700 hover:underline">
          Revenue
        </Link>
        .
      </p>
    </>
  );
}

function OnOff({ on }: { on: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${on ? "text-brand-700" : "text-ink-400"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-brand-500" : "bg-ink-300"}`} />
      {on ? "On" : "Off"}
    </span>
  );
}
