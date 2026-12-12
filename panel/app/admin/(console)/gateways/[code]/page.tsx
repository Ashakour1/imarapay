"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { COUNTRIES, formatDate } from "@/lib/format";
import { DECIMALS, formatMoney } from "@/lib/money";
import { GATEWAY_STATUS, currentRate, pct, scheduledRates, useConnectors, useGateway, type GatewayStatus } from "@/lib/gateways";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Spinner } from "@/components/ui";
import { readPrice } from "@/components/admin/price-fields";
import { GatewayLogo } from "@/components/gateway-logo";
import { ConfirmDialog } from "@/components/admin/confirm";
import { BackLink, ButtonLink, Callout, DetailList, Stat, Tabs, useTab } from "@/components/admin/page-parts";

const TABS = ["overview", "rates", "credentials"] as const;

type Dialog = { kind: "delete" } | { kind: "delete-rate"; id: string } | { kind: "clear"; mode: "test" | "live" } | { kind: "commission" };

export default function GatewayPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const { data: d, error: loadError, reload } = useGateway(code);
  const [tab, setTab] = useTab(TABS, "overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const connectors = useConnectors();

  if (!d) return loadError ? <Alert>{loadError}</Alert> : <Spinner />;

  const superAdmin = me.role === "super_admin";
  const finance = can(me.role, "finance");
  const p = d.provider;
  const current = currentRate(d);
  const scheduled = scheduledRates(d);
  const unit = p.currencies[0];
  const live = d.accounts.find((a) => a.mode === "live");
  const base = `/admin/gateways/${code}`;
  const ic = d.imarapayCommission;
  const perUnit = 10 ** (DECIMALS[unit] ?? 2); // cents in one dollar
  const totalBps = (current?.percentBps ?? 0) + (p.imarapayFeeEnabled ? (ic?.percentBps ?? 0) : 0);
  const totalFixed = Number(current?.fixedAmount ?? 0) + (p.imarapayFeeEnabled ? Number(ic?.fixedAmount ?? 0) : 0);
  const businessPays = `${pct(totalBps)}${totalFixed ? ` + ${formatMoney(totalFixed, unit)}` : ""}`;

  async function saveCommission(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const { percentBps, fixedAmount, minFee, maxFee } = readPrice(new FormData(e.currentTarget), unit);
      const price = { percentBps, fixedAmount, minFee, maxFee };
      if (ic) await adminApi(`/pricing/${ic.id}`, { method: "PATCH", body: price });
      else await adminApi("/pricing", { method: "POST", body: { method: code, merchantId: null, currency: null, ...price } });
      setDialog(null);
      await reload();
      setNotice(`ImaraPay commission saved for ${p.name}. New payments use it straight away.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function patch(body: Record<string, unknown>, message: string) {
    setError("");
    setNotice("");
    try {
      await adminApi(`/gateways/${code}`, { method: "PATCH", body });
      await reload();
      setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <BackLink href="/admin/gateways">Gateways</BackLink>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <GatewayLogo name={p.name} logo={p.logo} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{p.name}</h1>
            <Badge tone={GATEWAY_STATUS[p.status].tone}>{GATEWAY_STATUS[p.status].label}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-500">
            {p.operator} · {COUNTRIES[p.country] ?? p.country} · {p.type.replace("_", " ")} · {p.currencies.join(", ")} · <span className="font-mono text-xs">{p.code}</span>
          </p>
        </div>
        {superAdmin ? (
          <ButtonLink href={`${base}/edit`} variant="secondary">
            Edit gateway
          </ButtonLink>
        ) : null}
      </div>

      {error || notice ? <div className="mb-6">{error ? <Alert>{error}</Alert> : <Alert tone="green">{notice}</Alert>}</div> : null}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "rates", label: "Operator rates", count: d.commissions.length },
          { key: "credentials", label: "Credentials", dot: p.liveEnabled && !live?.hasCredentials },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-6">
          {p.status !== "active" ? (
            <Callout tone={p.status === "maintenance" ? "amber" : "gray"} title={p.status === "maintenance" ? "Under maintenance" : "Disabled"}>
              {GATEWAY_STATUS[p.status].hint}.
            </Callout>
          ) : !p.liveEnabled ? (
            <Callout
              tone="blue"
              title="Test mode only"
              action={
                superAdmin && !live?.hasCredentials ? (
                  <ButtonLink href={`${base}/credentials/live`} size="sm">
                    Add live credentials
                  </ButtonLink>
                ) : null
              }
            >
              {live?.hasCredentials ? "Live credentials are saved. Switch on live mode below when you're ready." : "Add live credentials before businesses can take real payments with it."}
            </Callout>
          ) : (
            <Callout tone="green" title="Taking live payments">
              Businesses can use {p.name} with both test and live keys.
            </Callout>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Business pays" value={businessPays} hint={p.imarapayFeeEnabled ? "gateway fee + ImaraPay" : "gateway fee only"} />
            <Stat label="Smallest payment" value={formatMoney(p.minAmount, unit)} />
            <Stat label="Largest payment" value={p.maxAmount === null ? "No limit" : formatMoney(p.maxAmount, unit)} />
            <Stat label="Payments, 30 days" value={d.stats30d.reduce((n, s) => n + s.payments, 0)} />
          </div>

          <Card>
            <CardHeader title="Fees" description="What a business pays on each payment through this gateway." />
            <div className="grid gap-3 px-5 py-5 sm:grid-cols-3 sm:px-6">
              <FeeBox
                label="Gateway fee"
                hint={`What ${p.operator} charges. Passed on to the business.`}
                value={current ? `${pct(current.percentBps)}${current.fixedAmount ? ` + ${formatMoney(current.fixedAmount, unit)}` : ""}` : "Not set"}
                action={finance ? <ButtonLink href={`${base}?tab=rates`} variant="ghost" size="sm">Change</ButtonLink> : null}
              />
              <FeeBox
                label="ImaraPay commission"
                hint={p.imarapayFeeEnabled ? "What ImaraPay earns." : "Switched off: ImaraPay earns nothing here."}
                value={
                  ic
                    ? `${pct(ic.percentBps)}${ic.fixedAmount ? ` + ${formatMoney(ic.fixedAmount, unit)}` : ""}${ic.minFee ? ` (min ${formatMoney(ic.minFee, unit)})` : ""}`
                    : "Not set"
                }
                muted={!p.imarapayFeeEnabled}
                action={
                  <span className="flex items-center gap-1">
                    {finance ? (
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "commission" })}>
                        {ic ? "Edit" : "Set"}
                      </Button>
                    ) : null}
                    <Switch
                      on={p.imarapayFeeEnabled}
                      disabled={!superAdmin}
                      label="ImaraPay commission"
                      onChange={(v) => patch({ imarapayFeeEnabled: v }, `ImaraPay commission ${v ? "on" : "off"} for ${p.name}.`)}
                    />
                  </span>
                }
              />
              <FeeBox label="Business pays" hint="On each payment. Custom prices per business are in Pricing." value={businessPays} strong />
            </div>
          </Card>

          <Card>
            <CardHeader title="Availability" description={superAdmin ? "Changes apply to new payments straight away." : "Only super admins can change this."} />
            <div className="grid gap-5 px-5 py-5 sm:px-6">
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(GATEWAY_STATUS) as GatewayStatus[]).map((s) => (
                  <button
                    key={s}
                    disabled={!superAdmin || p.status === s}
                    onClick={() => patch({ status: s }, `${p.name} is now ${GATEWAY_STATUS[s].label.toLowerCase()}.`)}
                    className={`rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-default ${p.status === s ? "border-navy-600 bg-navy-50/60 ring-1 ring-navy-600" : "border-ink-200 hover:border-ink-300 disabled:hover:border-ink-200"}`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                      <span className={`h-2 w-2 rounded-full ${s === "active" ? "bg-brand-500" : s === "maintenance" ? "bg-amber-500" : "bg-ink-300"}`} />
                      {GATEWAY_STATUS[s].label}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-500">{GATEWAY_STATUS[s].hint}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle label="Test mode" hint="Sandbox payments through the simulator" on={p.testEnabled} disabled={!superAdmin} onChange={(v) => patch({ testEnabled: v }, `Test mode ${v ? "on" : "off"} for ${p.name}.`)} />
                <Toggle
                  label="Live mode"
                  hint={live?.hasCredentials ? "Real payments from real customers" : "Add live credentials first"}
                  on={p.liveEnabled}
                  disabled={!superAdmin}
                  onChange={(v) => patch({ liveEnabled: v }, `Live mode ${v ? "on" : "off"} for ${p.name}.`)}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Last 30 days" />
            {d.stats30d.length === 0 ? (
              <EmptyState title="No payments yet" body={`Payment numbers for ${p.name} appear here once businesses start taking payments.`} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-right text-sm tabular-nums">
                  <thead className="border-b border-ink-100 text-xs text-ink-500">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium sm:px-6">Currency</th>
                      <th className="px-3 py-2.5 font-medium">Payments</th>
                      <th className="px-3 py-2.5 font-medium">Volume</th>
                      <th className="px-3 py-2.5 font-medium">Fees earned</th>
                      <th className="px-3 py-2.5 font-medium">Operator cost</th>
                      <th className="px-5 py-2.5 font-medium sm:px-6">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {d.stats30d.map((s) => (
                      <tr key={s.currency}>
                        <td className="px-5 py-3 text-left font-medium text-ink-900 sm:px-6">{s.currency}</td>
                        <td className="px-3 py-3 text-ink-700">{s.payments}</td>
                        <td className="px-3 py-3 text-ink-700">{formatMoney(s.volume, s.currency)}</td>
                        <td className="px-3 py-3 text-ink-700">{formatMoney(s.fees, s.currency)}</td>
                        <td className="px-3 py-3 text-ink-700">−{formatMoney(s.cost, s.currency)}</td>
                        <td className={`px-5 py-3 font-semibold sm:px-6 ${s.profit >= 0 ? "text-brand-700" : "text-red-700"}`}>{formatMoney(s.profit, s.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {superAdmin ? (
            <Card className="border-red-200">
              <CardHeader
                title="Delete gateway"
                description="Removes it with its rates, prices and saved credentials. Once it has taken payments, disable it instead: its payment history must stay."
                action={
                  <Button variant="danger" size="sm" onClick={() => setDialog({ kind: "delete" })}>
                    Delete gateway
                  </Button>
                }
              />
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === "rates" ? (
        <div className="grid gap-6">
          <Callout
            tone="blue"
            title={current ? `${p.operator} takes ${pct(current.percentBps)}${current.fixedAmount ? ` + ${formatMoney(current.fixedAmount, unit)}` : ""} per payment` : "No rate set"}
            action={
              finance ? (
                <ButtonLink href={`${base}/rates/new`} size="sm">
                  Add a new rate
                </ButtonLink>
              ) : null
            }
          >
            Rates are never edited. A new rate starts on a date, and past payments keep the rate they were charged.
            {scheduled.length ? ` ${scheduled.length} change${scheduled.length > 1 ? "s are" : " is"} scheduled.` : ""}
          </Callout>
          <Card>
            <CardHeader title="Rate history" description="Newest first." />
            <ul className="divide-y divide-ink-100">
              {d.commissions.map((c) => {
                const future = new Date(c.validFrom) > new Date();
                const inUse = c.id === current?.id;
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="w-28 text-lg font-semibold text-ink-900 tabular-nums">
                      {pct(c.percentBps)}
                      {c.fixedAmount ? <span className="block text-xs font-normal text-ink-500">+ {formatMoney(c.fixedAmount, c.currency ?? unit)}</span> : null}
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block text-ink-900">
                        {c.currency ?? "All currencies"} · from {formatDate(c.validFrom, true)}
                      </span>
                      <span className="block truncate text-ink-500">
                        {c.note ?? "No note"}
                        {c.createdByName ? ` · ${c.createdByName}` : ""}
                      </span>
                    </span>
                    {inUse ? <Badge tone="green">In use</Badge> : future ? <Badge tone="blue">Scheduled</Badge> : <Badge>Past</Badge>}
                    {future && finance ? (
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "delete-rate", id: c.id })}>
                        Delete
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      ) : null}

      {tab === "credentials" ? (
        <div className="grid gap-6">
          <Callout tone="blue" title="ImaraPay's own account with the operator">
            Our merchant number and API secrets. Secrets are encrypted when saved and never shown again; only their names are.
          </Callout>
          {(() => {
            const c = connectors.find((x) => x.code === p.connector);
            if (!c) return null;
            return (
              <Card>
                <CardHeader title={`Connects through ${c.name}`} description={c.testOnly ? "Simulated payments only. To take real payments, choose a real connection under Edit." : "Payments for this gateway go to this connection. Test credentials use its sandbox; live credentials use production."} />
                {c.callbackUrl ? (
                  <DetailList
                    rows={[
                      [
                        "Webhook URL",
                        <span key="u" className="flex items-center justify-end gap-2">
                          <span className="truncate font-mono text-xs">{c.callbackUrl}</span>
                          <button type="button" className="shrink-0 text-xs font-medium text-navy-700 hover:underline" onClick={() => navigator.clipboard.writeText(c.callbackUrl!).then(() => setNotice("Webhook URL copied."))}>
                            Copy
                          </button>
                        </span>,
                      ],
                      ["Needs", <span key="n" className="font-mono text-xs">{c.credentialFields.map((f) => f.key).join(", ")}</span>],
                      ...(c.docs ? ([["Docs", <a key="d" href={c.docs} target="_blank" rel="noreferrer" className="text-navy-700 hover:underline">{c.docs.replace(/^https?:\/\//, "")}</a>]] as [string, React.ReactNode][]) : []),
                    ]}
                  />
                ) : null}
              </Card>
            );
          })()}
          <div className="grid gap-6 lg:grid-cols-2">
            {d.accounts.map((a) => (
              <Card key={a.mode}>
                <CardHeader
                  title={a.mode === "live" ? "Live" : "Test"}
                  description={a.mode === "live" ? "Used for real payments." : p.connector === "sandbox" ? "Not needed: test mode uses the built-in simulator." : "Optional: with them, test payments go to the gateway's sandbox; without, to the built-in simulator."}
                  action={a.hasCredentials ? <Badge tone="green">Configured</Badge> : <Badge>Not set</Badge>}
                />
                <DetailList
                  rows={[
                    [
                      "Merchant number",
                      <span key="m" className="font-mono text-xs">
                        {a.merchantCode ?? "—"}
                      </span>,
                    ],
                    [
                      "Secrets",
                      <span key="s" className="font-mono text-xs">
                        {a.credentialKeys.length ? a.credentialKeys.map((k) => `${k}=••••`).join("  ") : "—"}
                      </span>,
                    ],
                    ["Last updated", a.updatedAt ? `${formatDate(a.updatedAt, true)}${a.updatedByName ? ` by ${a.updatedByName}` : ""}` : "—"],
                  ]}
                />
                {superAdmin ? (
                  <div className="flex justify-end gap-2 border-t border-ink-100 px-5 py-3 sm:px-6">
                    {a.hasCredentials || a.merchantCode ? (
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "clear", mode: a.mode })}>
                        Remove
                      </Button>
                    ) : null}
                    <ButtonLink href={`${base}/credentials/${a.mode}`} variant="secondary" size="sm">
                      {a.hasCredentials ? "Update" : "Add credentials"}
                    </ButtonLink>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      <Modal open={dialog?.kind === "commission"} title="ImaraPay commission" onClose={() => setDialog(null)}>
        <form onSubmit={saveCommission} className="grid gap-4">
          {error ? <Alert>{error}</Alert> : null}
          <p className="text-sm text-ink-600">
            The default for every business on {p.name}. The business pays it on top of the gateway fee{current ? ` (${pct(current.percentBps)})` : ""}. Custom deals for one business are in Pricing.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Percentage" hint="e.g. 1.5">
              {(id) => <Input id={id} name="percent" inputMode="decimal" defaultValue={ic ? String(ic.percentBps / 100) : "1.5"} required />}
            </Field>
            <Field label={`Fixed (${unit})`} hint="Optional, e.g. 0.10">
              {(id) => <Input id={id} name="fixed" inputMode="decimal" defaultValue={ic?.fixedAmount ? String(ic.fixedAmount / perUnit) : ""} placeholder="0" />}
            </Field>
            <Field label={`Minimum (${unit})`} hint="Optional">
              {(id) => <Input id={id} name="minFee" inputMode="decimal" defaultValue={ic?.minFee ? String(ic.minFee / perUnit) : ""} placeholder="0" />}
            </Field>
            <Field label={`Maximum (${unit})`} hint="Empty = no cap">
              {(id) => <Input id={id} name="maxFee" inputMode="decimal" defaultValue={ic?.maxFee ? String(ic.maxFee / perUnit) : ""} />}
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title={`Delete ${p.name}?`}
        confirmLabel="Delete gateway"
        typeToConfirm={p.code}
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await adminApi(`/gateways/${code}`, { method: "DELETE" });
          router.push("/admin/gateways");
        }}
      >
        Its rates, prices and saved credentials are deleted too. Type the code to confirm.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog?.kind === "delete-rate"}
        title="Delete scheduled rate?"
        confirmLabel="Delete rate"
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await adminApi(`/gateways/${code}/commissions/${(dialog as { id: string }).id}`, { method: "DELETE" });
          setDialog(null);
          await reload();
          setNotice("Scheduled rate deleted.");
        }}
      >
        It hasn&apos;t started yet, so no payment used it. The current rate stays in place.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog?.kind === "clear"}
        title="Remove these credentials?"
        confirmLabel="Remove"
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await adminApi(`/gateways/${code}/accounts/${(dialog as { mode: string }).mode}`, { method: "PUT", body: { merchantCode: null, credentials: {} } });
          setDialog(null);
          await reload();
          setNotice("Credentials removed.");
        }}
      >
        The merchant number and saved secrets are deleted. Removing live credentials also switches live mode off.
      </ConfirmDialog>
    </>
  );
}

function FeeBox({ label, hint, value, action, muted = false, strong = false }: { label: string; hint: string; value: string; action?: ReactNode; muted?: boolean; strong?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${strong ? "border-navy-200 bg-navy-50/50" : "border-ink-200"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-500">{label}</span>
        {action}
      </div>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${muted ? "text-ink-400 line-through" : "text-ink-900"}`}>{value}</p>
      <p className="mt-0.5 text-xs text-ink-500">{hint}</p>
    </div>
  );
}

function Switch({ on, disabled, label, onChange }: { on: boolean; disabled: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? "bg-brand-600" : "bg-ink-300"}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
    </button>
  );
}

function Toggle({ label, hint, on, disabled, onChange }: { label: string; hint: string; on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 px-4 py-3">
      <span>
        <span className="block text-sm font-semibold text-ink-900">{label}</span>
        <span className="block text-xs text-ink-500">{hint}</span>
      </span>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-brand-500" : "bg-ink-200"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}
