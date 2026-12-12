"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/lib/admin";
import { adminApi } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { Alert, Badge, Button, Card, PageHeader, Spinner, type Tone } from "@/components/ui";
import { Segmented } from "@/components/admin/page-parts";
import { GatewayLogo } from "@/components/gateway-logo";

type Health = "healthy" | "degraded" | "down" | "quiet" | "paused" | "off";
type Row = {
  code: string;
  name: string;
  logo: string | null;
  connector: string;
  status: "active" | "maintenance" | "disabled";
  health: Health;
  payments24h: number;
  successRate24h: number | null;
  successRate1h: number | null;
  gatewayErrors24h: number;
  avgResponseMs: number | null;
  lastError: { code: string; message: string | null; at: string } | null;
  hours: { ok: number; failed: number }[];
};

const LOOK: Record<Health, { label: string; tone: Tone; dot: string; hint: string }> = {
  healthy: { label: "Healthy", tone: "green", dot: "bg-brand-500", hint: "Payments are going through." },
  degraded: { label: "Unstable", tone: "amber", dot: "bg-amber-400", hint: "More gateway errors or failures than usual in 24 hours." },
  down: { label: "Failing", tone: "red", dot: "bg-red-500", hint: "Most payments in the last hour hit a gateway error." },
  quiet: { label: "No payments", tone: "gray", dot: "bg-ink-300", hint: "Nothing in the last 24 hours, so nothing to judge." },
  paused: { label: "Paused", tone: "amber", dot: "bg-amber-400", hint: "New payments are refused with a clear message." },
  off: { label: "Off", tone: "gray", dot: "bg-ink-300", hint: "Hidden from businesses and the API." },
};

/** 24 small bars, one per hour: green = paid, red = failed. */
function HourBars({ hours }: { hours: Row["hours"] }) {
  const max = Math.max(1, ...hours.map((h) => h.ok + h.failed));
  return (
    <div className="flex h-10 items-end gap-[3px]" aria-label="Payments per hour, last 24 hours">
      {hours.map((h, i) => (
        <div key={i} className="flex h-full flex-1 flex-col justify-end overflow-hidden rounded-[2px] bg-ink-50" title={`${h.ok} paid, ${h.failed} failed`}>
          <div className="bg-red-400" style={{ height: `${(h.failed / max) * 100}%` }} />
          <div className="bg-brand-500" style={{ height: `${(h.ok / max) * 100}%` }} />
        </div>
      ))}
    </div>
  );
}

export default function GatewayHealthPage() {
  const { me } = useAdmin();
  const [mode, setMode] = useState<"live" | "test">("live");
  const [data, setData] = useState<{ data: Row[]; checkedAt: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => adminApi<{ data: Row[]; checkedAt: string }>(`/gateways-health?mode=${mode}`).then(setData), [mode]);
  useEffect(() => {
    adminApi<{ data: Row[]; checkedAt: string }>(`/gateways-health?mode=${mode}`)
      .then(setData)
      .catch((e) => setError(e.message));
    const timer = setInterval(() => load().catch(() => {}), 60_000);
    return () => clearInterval(timer);
  }, [mode, load]);

  const setStatus = async (g: Row, status: "active" | "maintenance") => {
    setBusy(g.code);
    setError("");
    try {
      await adminApi(`/gateways/${g.code}`, { method: "PATCH", body: { status } });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const problems = data?.data.filter((g) => g.health === "down" || g.health === "degraded") ?? [];

  return (
    <>
      <PageHeader
        title="Gateway health"
        description="How each payment method is doing right now: success rate, gateway errors and response time. Checks again every minute."
        action={<Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: "live", label: "Live" }, { value: "test", label: "Test" }]} />}
      />

      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        {problems.length ? (
          <Alert tone="amber">
            {problems.map((p) => p.name).join(", ")} {problems.length === 1 ? "has" : "have"} problems. {me.role === "super_admin" ? "Pause a gateway to stop new payments going to it." : "A super admin can pause it."}
          </Alert>
        ) : null}

        {!data ? (
          <Spinner />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {data.data.map((g) => {
              const look = LOOK[g.health];
              return (
                <Card key={g.code}>
                  <div className="grid gap-4 p-5">
                    <div className="flex items-start gap-3">
                      <GatewayLogo name={g.name} logo={g.logo} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/admin/gateways/${g.code}`} className="font-semibold text-ink-900 hover:text-navy-700">
                          {g.name}
                        </Link>
                        <p className="text-xs text-ink-500">
                          Through {g.connector} · {look.hint}
                        </p>
                      </div>
                      <Badge tone={look.tone}>
                        <span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${look.dot} ${g.health === "down" ? "animate-pulse" : ""}`} />
                        {look.label}
                      </Badge>
                    </div>

                    <dl className="grid grid-cols-4 gap-3 text-sm">
                      {[
                        ["Paid, 24 h", g.successRate24h === null ? "—" : `${g.successRate24h}%`],
                        ["Paid, 1 h", g.successRate1h === null ? "—" : `${g.successRate1h}%`],
                        ["Gateway errors", String(g.gatewayErrors24h)],
                        ["Response", g.avgResponseMs === null ? "—" : g.avgResponseMs < 1000 ? `${g.avgResponseMs} ms` : `${(g.avgResponseMs / 1000).toFixed(1)} s`],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-xs text-ink-500">{k}</dt>
                          <dd className={`mt-0.5 font-semibold tabular-nums ${k === "Gateway errors" && g.gatewayErrors24h ? "text-red-700" : "text-ink-900"}`}>{v}</dd>
                        </div>
                      ))}
                    </dl>

                    <div>
                      <HourBars hours={g.hours} />
                      <div className="mt-1 flex justify-between text-[11px] text-ink-400">
                        <span>24 h ago</span>
                        <span>{g.payments24h} payments</span>
                        <span>now</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-3">
                      <p className="min-w-0 flex-1 truncate text-xs text-ink-500">
                        {g.lastError ? (
                          <>
                            Last gateway error {timeAgo(g.lastError.at)}: <span className="text-ink-700">{g.lastError.message ?? g.lastError.code}</span>
                          </>
                        ) : (
                          "No gateway errors in 24 hours."
                        )}
                      </p>
                      {me.role === "super_admin" && g.status !== "disabled" ? (
                        g.status === "maintenance" ? (
                          <Button size="sm" loading={busy === g.code} onClick={() => setStatus(g, "active")}>
                            Resume payments
                          </Button>
                        ) : (
                          <Button size="sm" variant="danger" loading={busy === g.code} onClick={() => setStatus(g, "maintenance")}>
                            Pause payments
                          </Button>
                        )
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        {data ? <p className="text-xs text-ink-400">Checked {timeAgo(data.checkedAt)}. A customer declining or not paying isn&apos;t a gateway error: only the gateway failing to answer is.</p> : null}
      </div>
    </>
  );
}
