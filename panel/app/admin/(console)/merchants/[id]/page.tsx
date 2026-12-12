"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi, staffClient } from "@/lib/api";
import { KYB, MERCHANT_STATUS, can, describeAction, useAdmin, type AuditRow } from "@/lib/admin";
import { BUSINESS_TYPES, COUNTRIES, DOC_TYPES, OWNER_ID_TYPES, ROLES, WALLETS, formatBytes, formatDate } from "@/lib/format";
import { merchantName, missingApprovals, useMerchant, type MerchantDetail, type MerchantDoc } from "@/lib/merchant";
import type { ApiKey, DocType } from "@/lib/types";
import { INTEGRATIONS } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Modal, Spinner } from "@/components/ui";
import { initials } from "@/components/dashboard-shell";
import { ConfirmDialog, RowActions } from "@/components/admin/confirm";
import { LimitsCard } from "@/components/admin/limits-card";
import { BalanceCard } from "@/components/admin/balance-card";
import { CreateKeyModal, SecretReveal } from "@/components/api-key-modals";
import { BackLink, ButtonLink, Callout, DetailList, Stat, Tabs, useTab } from "@/components/admin/page-parts";

const TABS = ["overview", "verification", "users", "payouts", "keys", "limits", "activity"] as const;
type Tab = (typeof TABS)[number];

const docTone = { pending: "amber", approved: "green", rejected: "red" } as const;

type Dialog =
  | { kind: "preview"; fileName: string; mimeType: string; sha256?: string; url: string }
  | { kind: "delete" }
  | { kind: "delete-user"; id: string; label: string }
  | { kind: "delete-payout"; id: string; label: string }
  | { kind: "revoke-key"; id: string; label: string }
  | { kind: "create-key" }
  | { kind: "new-key"; key: ApiKey };

export default function MerchantPage() {
  const { id } = useParams<{ id: string }>();
  const { me, refreshStats } = useAdmin();
  const router = useRouter();
  const { data, error: loadError, reload } = useMerchant(id);
  const [tab, setTab] = useTab(TABS, "overview");
  const [activity, setActivity] = useState<AuditRow[] | null>(null);
  // A message the "new merchant" page left about documents that failed to upload.
  const [error, setError] = useState(() => {
    const message = typeof window === "undefined" ? null : sessionStorage.getItem(`merchant-doc-error:${id}`);
    return message ? `The merchant was created, but these documents were not saved. ${message}` : "";
  });
  const [dialog, setDialog] = useState<Dialog | null>(null);

  useEffect(() => {
    adminApi<{ data: AuditRow[] }>(`/merchants/${id}/audit`)
      .then((r) => setActivity(r.data))
      .catch(() => setActivity([]));
  }, [id, data]);

  useEffect(() => {
    sessionStorage.removeItem(`merchant-doc-error:${id}`);
  }, [id]);

  if (!data) return loadError ? <Alert>{loadError}</Alert> : <Spinner />;

  const m = data.merchant;
  const compliance = can(me.role, "compliance");
  const finance = can(me.role, "finance");
  const superAdmin = me.role === "super_admin";
  const missing = missingApprovals(data);
  const owner = data.owner;
  const toReview = data.documents.filter((d) => d.status === "pending").length;
  const unverifiedPayouts = data.payoutAccounts.filter((p) => !p.verifiedAt).length;
  const base = `/admin/merchants/${id}`;

  async function act(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      setDialog(null);
      await Promise.all([reload(), refreshStats()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function viewOwnerId() {
    if (!owner?.idFileName) return;
    setError("");
    try {
      const res = await staffClient.raw(`/merchants/${id}/owner/id-image`);
      setDialog({ kind: "preview", fileName: owner.idFileName, mimeType: res.headers.get("content-type") ?? "", url: URL.createObjectURL(await res.blob()) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function preview(doc: MerchantDoc) {
    setError("");
    try {
      const res = await staffClient.raw(`/documents/${doc.id}/file`);
      setDialog({ kind: "preview", fileName: doc.fileName, mimeType: doc.mimeType, sha256: doc.sha256, url: URL.createObjectURL(await res.blob()) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <BackLink href="/admin/merchants">All merchants</BackLink>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-navy-900 text-base font-semibold text-white">{initials(m.legalName)}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{merchantName(m)}</h1>
            <Badge tone={KYB[m.kybStatus].tone}>{KYB[m.kybStatus].text}</Badge>
            <Badge tone={MERCHANT_STATUS[m.status].tone}>{MERCHANT_STATUS[m.status].text}</Badge>
          </div>
          <p className="mt-1 truncate text-sm text-ink-500">
            {m.legalName} · {COUNTRIES[m.country] ?? m.country} · {m.tierName ?? m.tierCode} plan · joined {formatDate(m.createdAt)}
          </p>
        </div>
        {compliance ? (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`${base}/edit`} variant="secondary">
              Edit
            </ButtonLink>
            {m.status === "active" ? (
              <ButtonLink href={`${base}/status?to=suspended`} variant="danger">
                Suspend
              </ButtonLink>
            ) : null}
            {m.status === "suspended" ? <ButtonLink href={`${base}/status?to=active`}>Reactivate</ButtonLink> : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mb-6">
          <Alert>{error}</Alert>
        </div>
      ) : null}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "verification", label: "Verification", count: data.documents.length, dot: m.kybStatus === "submitted" },
          { key: "users", label: "Users", count: data.users.length },
          { key: "payouts", label: "Balance and payouts", count: data.payoutAccounts.length, dot: unverifiedPayouts > 0 },
          { key: "keys", label: "API keys", count: data.apiKeys.filter((k) => !k.revokedAt).length },
          { key: "limits", label: "Limits" },
          { key: "activity", label: "Activity" },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-6">
          <NextStep d={data} missing={missing} toReview={toReview} unverifiedPayouts={unverifiedPayouts} compliance={compliance} finance={finance} base={base} onTab={setTab} />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Documents approved" value={`${data.requiredDocuments.length - missing.length} of ${data.requiredDocuments.length}`} hint="required" />
            <Stat label="Users" value={data.users.length} hint={`${data.users.filter((u) => u.invitePending).length} invited`} />
            <Stat label="Payout accounts" value={data.payoutAccounts.length} hint={`${data.payoutAccounts.length - unverifiedPayouts} verified`} />
            <Stat label="Active API keys" value={data.apiKeys.filter((k) => !k.revokedAt).length} hint={`${data.apiKeys.filter((k) => !k.revokedAt && k.mode === "live").length} live`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Business details"
                action={
                  compliance ? (
                    <ButtonLink href={`${base}/edit`} variant="ghost" size="sm">
                      Edit
                    </ButtonLink>
                  ) : null
                }
              />
              <DetailList
                rows={[
                  ["Legal name", m.legalName],
                  ["Trading name", m.tradingName ?? "—"],
                  ["Type", BUSINESS_TYPES[m.businessType]],
                  ["Country", COUNTRIES[m.country] ?? m.country],
                  ["Registration no.", m.registrationNo ?? "—"],
                  ["Website", m.website ?? "—"],
                  ["Plan", m.tierName ?? m.tierCode],
                ]}
              />
            </Card>
            <div className="grid content-start gap-6">
              <Card>
                <CardHeader title="Owner details" description="Stored for this merchant, separate from the people who can sign in." />
                {owner ? (
                  <>
                    <DetailList
                      rows={[
                        ["Name", owner.fullName],
                        ["Email", owner.email],
                        ["Phone", owner.phone ?? "—"],
                        ["ID type", owner.idType ? OWNER_ID_TYPES[owner.idType] : "—"],
                        ["ID number", owner.idNumber ?? "—"],
                        ["ID image", owner.idFileName ?? "—"],
                      ]}
                    />
                    {owner.idFileName && compliance ? (
                      <div className="border-t border-ink-100 px-5 py-3 sm:px-6">
                        <Button variant="secondary" size="sm" onClick={viewOwnerId}>
                          View ID image
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="px-5 py-4 text-sm text-ink-500 sm:px-6">No owner details yet.</p>
                )}
              </Card>
              {m.kybNote ? (
                <Card>
                  <CardHeader title="Last verification note" description={m.kybReviewedAt ? formatDate(m.kybReviewedAt, true) : undefined} />
                  <p className="px-5 py-4 text-sm text-ink-700 sm:px-6">{m.kybNote}</p>
                </Card>
              ) : null}
            </div>
          </div>

          <IntegrationOptions id={id} current={m.integrations} canEdit={compliance} onSaved={reload} />

          {superAdmin ? (
            <Card className="border-red-200">
              <CardHeader
                title="Delete merchant"
                description="Deletes the business with its users, keys, documents and payout accounts. Once it has taken payments it will be closed instead, so its money records stay."
                action={
                  <Button variant="danger" size="sm" onClick={() => setDialog({ kind: "delete" })}>
                    Delete merchant
                  </Button>
                }
              />
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === "verification" ? (
        <VerificationTab
          d={data}
          missing={missing}
          compliance={compliance}
          base={base}
          onPreview={preview}
          onApprove={(doc) => act(() => adminApi(`/documents/${doc.id}/review`, { method: "POST", body: { status: "approved" } }))}
        />
      ) : null}

      {tab === "users" ? (
        <Card>
          <CardHeader
            title="Users"
            description="People who can sign in to this merchant's dashboard. ImaraPay manages them here."
            action={
              compliance ? (
                <ButtonLink href={`${base}/users/new`} size="sm">
                  Add user
                </ButtonLink>
              ) : null
            }
          />
          <ul className="divide-y divide-ink-100">
            {data.users.map((u) => (
              <li key={u.id} className={`flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6 ${u.status !== "active" ? "opacity-60" : ""}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-semibold text-ink-700">{initials(u.fullName)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-900">
                    {u.fullName}
                    {u.status === "suspended" ? <Badge tone="red">Disabled</Badge> : u.invitePending ? <Badge tone="amber">Invite pending</Badge> : null}
                  </span>
                  <span className="block truncate text-sm text-ink-500">
                    {u.email} · {u.invitePending ? "hasn't accepted yet" : `last sign-in ${formatDate(u.lastLoginAt, true)}`}
                  </span>
                </span>
                <Badge tone={u.role === "owner" ? "green" : "gray"}>{ROLES[u.role].label}</Badge>
                {compliance ? (
                  <RowActions>
                    <ButtonLink href={`${base}/users/${u.id}`} variant="ghost" size="sm">
                      Edit
                    </ButtonLink>
                    {u.role !== "owner" ? (
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "delete-user", id: u.id, label: `${u.fullName} (${u.email})` })}>
                        Delete
                      </Button>
                    ) : null}
                  </RowActions>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {tab === "payouts" ? (
        <div className="grid gap-6">
        {finance ? <BalanceCard merchantId={id} /> : null}
        <Card>
          <CardHeader title="Payout accounts" description="Where this business gets paid. Check the name on the account matches the legal name before verifying." />
          {data.payoutAccounts.length === 0 ? (
            <EmptyState title="No payout accounts" body="The merchant hasn't added a bank account or wallet yet." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {data.payoutAccounts.map((p) => {
                const label = `${p.type === "bank" ? p.bankName : (WALLETS[p.walletProvider ?? ""] ?? p.walletProvider)} •••• ${p.accountLast4}`;
                const nameDiffers = p.accountName.trim().toLowerCase() !== m.legalName.trim().toLowerCase();
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-900">
                        {label}
                        <Badge>{p.currency}</Badge>
                        {p.isDefault ? <Badge tone="blue">Default</Badge> : null}
                      </span>
                      <span className="block text-sm text-ink-500">
                        Name on account: {p.accountName}
                        {nameDiffers ? <span className="font-medium text-amber-700"> · differs from the legal name</span> : null}
                      </span>
                    </span>
                    {p.verifiedAt ? <Badge tone="green">Verified{p.verifiedByName ? ` by ${p.verifiedByName}` : ""}</Badge> : <Badge tone="amber">Not verified</Badge>}
                    <RowActions>
                      {finance ? (
                        <Button
                          variant={p.verifiedAt ? "ghost" : "secondary"}
                          size="sm"
                          onClick={() => act(() => adminApi(`/payout-accounts/${p.id}/verify`, { method: "POST", body: { verified: !p.verifiedAt } }))}
                        >
                          {p.verifiedAt ? "Unverify" : "Mark verified"}
                        </Button>
                      ) : null}
                      {compliance ? (
                        <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "delete-payout", id: p.id, label })}>
                          Delete
                        </Button>
                      ) : null}
                    </RowActions>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        </div>
      ) : null}

      {tab === "keys" ? (
        <Card>
          <CardHeader
            title="API keys"
            description="Keys this business uses to call ImaraPay. Suspending the business revokes its live keys."
            action={
              compliance && m.status !== "closed" ? (
                <Button size="sm" onClick={() => setDialog({ kind: "create-key" })}>
                  Create key
                </Button>
              ) : null
            }
          />
          {data.apiKeys.length === 0 ? (
            <EmptyState title="No API keys" body="No key yet. Create one for the business, or let them create it in their dashboard." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {data.apiKeys.map((k) => (
                <li key={k.id} className={`flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6 ${k.revokedAt ? "opacity-50" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink-900">{k.name}</span>
                    <span className="block font-mono text-xs text-ink-500">
                      {k.prefix}•••• · created {formatDate(k.createdAt)} · last used {formatDate(k.lastUsedAt, true)}
                    </span>
                  </span>
                  {k.revokedAt ? <Badge>Revoked</Badge> : <Badge tone={k.mode === "live" ? "green" : "amber"}>{k.mode === "live" ? "Live" : "Test"}</Badge>}
                  {compliance && !k.revokedAt ? (
                    <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "revoke-key", id: k.id, label: `${k.prefix}••••` })}>
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === "limits" ? <LimitsCard merchantId={m.id} editable={compliance} /> : null}

      {tab === "activity" ? (
        <Card>
          <CardHeader title="Activity" description="Everything the merchant and ImaraPay staff did on this account, newest first." />
          {!activity ? (
            <Spinner />
          ) : activity.length === 0 ? (
            <EmptyState title="No activity yet" body="Actions appear here as they happen." />
          ) : (
            <ol className="px-5 py-4 sm:px-6">
              {activity.map((a) => (
                <li key={a.id} className="relative flex gap-3 pb-5 last:pb-0">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.actorType === "user" ? "bg-amber-500" : "bg-brand-500"}`} />
                  <span className="min-w-0 text-sm">
                    <span className="text-ink-700">
                      <span className="font-medium text-ink-900">{a.actorName ?? "System"}</span>
                      {a.actorType === "user" ? <span className="text-ink-400"> (staff)</span> : null} {describeAction(a.action)}
                    </span>
                    {typeof a.details?.note === "string" ? <span className="block text-ink-500">“{a.details.note}”</span> : null}
                    {typeof a.details?.reason === "string" ? <span className="block text-ink-500">“{a.details.reason}”</span> : null}
                    <span className="block text-xs text-ink-400">{formatDate(a.createdAt, true)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      ) : null}

      {/* Short yes/no confirmations stay as dialogs */}
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title={`Delete ${m.legalName}?`}
        confirmLabel="Delete merchant"
        typeToConfirm={m.legalName}
        onClose={() => setDialog(null)}
        onConfirm={async ({ typed }) => {
          const r = await adminApi<{ result: "deleted" | "closed" }>(`/merchants/${id}`, { method: "DELETE", body: { confirm: typed } });
          await refreshStats();
          if (r.result === "deleted") router.push("/admin/merchants");
          else {
            setDialog(null);
            await reload();
          }
        }}
      >
        This can&apos;t be undone. If the business has taken payments it&apos;s closed instead, so its money records stay. Type the legal business name to confirm.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog?.kind === "delete-user"}
        title="Delete user?"
        confirmLabel="Delete user"
        onClose={() => setDialog(null)}
        onConfirm={() => act(() => adminApi(`/merchants/${id}/users/${(dialog as { id: string }).id}`, { method: "DELETE" }))}
      >
        {dialog?.kind === "delete-user" ? `${dialog.label} loses access to ${m.legalName} straight away.` : ""}
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog?.kind === "delete-payout"}
        title="Delete payout account?"
        confirmLabel="Delete account"
        onClose={() => setDialog(null)}
        onConfirm={() => act(() => adminApi(`/merchants/${id}/payout-accounts/${(dialog as { id: string }).id}`, { method: "DELETE" }))}
      >
        {dialog?.kind === "delete-payout" ? `${dialog.label} will no longer receive payouts.` : ""}
      </ConfirmDialog>
      <CreateKeyModal
        open={dialog?.kind === "create-key"}
        verified={m.kybStatus === "approved" && m.status === "active"}
        create={(body) => adminApi<ApiKey>(`/merchants/${id}/api-keys`, { method: "POST", body })}
        onClose={() => setDialog(null)}
        onCreated={async (key) => {
          setDialog({ kind: "new-key", key });
          await reload();
        }}
      />
      <Modal open={dialog?.kind === "new-key"} title="Copy the secret key" onClose={() => setDialog(null)}>
        {dialog?.kind === "new-key" ? <SecretReveal apiKey={dialog.key} onDone={() => setDialog(null)} /> : null}
      </Modal>
      <ConfirmDialog
        open={dialog?.kind === "revoke-key"}
        title="Revoke API key?"
        confirmLabel="Revoke key"
        onClose={() => setDialog(null)}
        onConfirm={() => act(() => adminApi(`/merchants/${id}/api-keys/${(dialog as { id: string }).id}/revoke`, { method: "POST" }))}
      >
        {dialog?.kind === "revoke-key" ? `Any server using ${dialog.label} stops working immediately. The merchant can create a new key.` : ""}
      </ConfirmDialog>
      <Modal
        open={dialog?.kind === "preview"}
        title={dialog?.kind === "preview" ? dialog.fileName : ""}
        onClose={() => {
          if (dialog?.kind === "preview") URL.revokeObjectURL(dialog.url);
          setDialog(null);
        }}
      >
        {dialog?.kind === "preview" ? (
          <div className="grid gap-3">
            {dialog.mimeType.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={dialog.url} alt={dialog.fileName} className="max-h-[60vh] w-full rounded-lg object-contain ring-1 ring-ink-100" />
            ) : (
              <iframe src={dialog.url} title={dialog.fileName} className="h-[60vh] w-full rounded-lg ring-1 ring-ink-100" />
            )}
            {dialog.sha256 ? <p className="font-mono text-[11px] break-all text-ink-400">SHA-256 {dialog.sha256}</p> : null}
            <p className="text-xs text-ink-500">This view was recorded in the audit log.</p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

/** The one thing staff should do next on this merchant. */
function NextStep({
  d,
  missing,
  toReview,
  unverifiedPayouts,
  compliance,
  finance,
  base,
  onTab,
}: {
  d: MerchantDetail;
  missing: DocType[];
  toReview: number;
  unverifiedPayouts: number;
  compliance: boolean;
  finance: boolean;
  base: string;
  onTab: (t: Tab) => void;
}) {
  const m = d.merchant;
  const decide = compliance ? (
    <div className="flex gap-2">
      <ButtonLink href={`${base}/decision?d=reject`} variant="danger" size="sm">
        Reject
      </ButtonLink>
      <ButtonLink href={`${base}/decision?d=approve`} size="sm">
        Approve business
      </ButtonLink>
    </div>
  ) : null;

  if (m.status === "suspended") {
    return (
      <Callout
        tone="red"
        title="This business is suspended"
        action={
          compliance ? (
            <ButtonLink href={`${base}/status?to=active`} size="sm">
              Reactivate
            </ButtonLink>
          ) : null
        }
      >
        It can&apos;t take live payments, and its live API keys were revoked.
      </Callout>
    );
  }
  if (m.kybStatus === "submitted" && missing.length === 0) {
    return (
      <Callout tone="green" title="Ready for a decision" action={decide}>
        Every required document is approved. Approving makes the business active and lets it take live payments.
      </Callout>
    );
  }
  if (m.kybStatus === "submitted") {
    return (
      <Callout
        tone="amber"
        title={`Documents to review: ${toReview || missing.length}`}
        action={
          <Button size="sm" onClick={() => onTab("verification")}>
            Review documents
          </Button>
        }
      >
        The business submitted its documents. Approve each required one, then approve the business.
      </Callout>
    );
  }
  if (m.kybStatus === "rejected") {
    return (
      <Callout tone="amber" title="Waiting for the business">
        Verification was rejected. The business needs to upload new documents and submit again.
      </Callout>
    );
  }
  if (m.kybStatus === "not_started") {
    return (
      <Callout tone="gray" title="Not submitted yet">
        The business hasn&apos;t sent its documents for review. It can use test mode meanwhile.
      </Callout>
    );
  }
  if (unverifiedPayouts > 0) {
    return (
      <Callout
        tone="amber"
        title={`Payout account${unverifiedPayouts > 1 ? "s" : ""} to verify: ${unverifiedPayouts}`}
        action={
          <Button size="sm" variant={finance ? "primary" : "secondary"} onClick={() => onTab("payouts")}>
            Open payout accounts
          </Button>
        }
      >
        Check each account belongs to this business before money is paid out to it.
      </Callout>
    );
  }
  return (
    <Callout tone="green" title="Verified and in good standing">
      Nothing needs attention right now.
    </Callout>
  );
}

function VerificationTab({
  d,
  missing,
  compliance,
  base,
  onPreview,
  onApprove,
}: {
  d: MerchantDetail;
  missing: DocType[];
  compliance: boolean;
  base: string;
  onPreview: (doc: MerchantDoc) => void;
  onApprove: (doc: MerchantDoc) => void;
}) {
  const types: DocType[] = [...d.requiredDocuments, ...(["tax_cert"] as DocType[]).filter((t) => !d.requiredDocuments.includes(t))];
  const submitted = d.merchant.kybStatus === "submitted";

  return (
    <div className="grid gap-6">
      {submitted && compliance ? (
        missing.length ? (
          <Callout tone="amber" title={`${missing.length} required document${missing.length > 1 ? "s" : ""} still to approve`}>
            {missing.map((t) => DOC_TYPES[t].label).join(", ")}. Open each file, then approve or reject it.
          </Callout>
        ) : (
          <Callout
            tone="green"
            title="All required documents approved"
            action={
              <div className="flex gap-2">
                <ButtonLink href={`${base}/decision?d=reject`} variant="danger" size="sm">
                  Reject
                </ButtonLink>
                <ButtonLink href={`${base}/decision?d=approve`} size="sm">
                  Approve business
                </ButtonLink>
              </div>
            }
          >
            You can now approve the business.
          </Callout>
        )
      ) : null}

      <Card>
        <CardHeader title="Documents" description={`${d.requiredDocuments.length - missing.length} of ${d.requiredDocuments.length} required documents approved`} />
        <ul className="divide-y divide-ink-100">
          {types.map((type) => {
            const docs = d.documents.filter((x) => x.type === type);
            const required = d.requiredDocuments.includes(type);
            return (
              <li key={type} className="px-5 py-5 sm:px-6">
                <p className="text-sm font-semibold text-ink-900">
                  {DOC_TYPES[type].label}
                  <span className="ml-2 text-xs font-normal text-ink-400">{required ? "Required" : "Optional"}</span>
                </p>
                <p className="text-sm text-ink-500">{DOC_TYPES[type].hint}</p>
                {docs.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-400">Not uploaded.</p>
                ) : (
                  <ul className="mt-3 grid gap-2">
                    {docs.map((doc) => (
                      <li key={doc.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-100 bg-ink-50/40 px-4 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink-900">{doc.fileName}</span>
                          <span className="block text-xs text-ink-500">
                            {formatBytes(doc.sizeBytes)} · uploaded {formatDate(doc.createdAt, true)}
                            {doc.reviewedByName ? ` · reviewed by ${doc.reviewedByName}` : ""}
                          </span>
                          {doc.reviewNote ? <span className="mt-1 block text-xs text-red-700">“{doc.reviewNote}”</span> : null}
                        </span>
                        <Badge tone={docTone[doc.status]}>{doc.status === "pending" ? "To review" : doc.status === "approved" ? "Approved" : "Rejected"}</Badge>
                        {compliance ? (
                          <span className="flex gap-1.5">
                            <Button variant="secondary" size="sm" onClick={() => onPreview(doc)}>
                              View
                            </Button>
                            {doc.status !== "approved" ? (
                              <Button size="sm" onClick={() => onApprove(doc)}>
                                Approve
                              </Button>
                            ) : null}
                            {doc.status !== "rejected" ? (
                              <ButtonLink href={`${base}/documents/${doc.id}/reject`} variant="danger" size="sm">
                                Reject
                              </ButtonLink>
                            ) : null}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-xs text-ink-500">
        Every file you open is recorded in the{" "}
        <Link href={`${base}?tab=activity`} className="font-medium text-navy-700 hover:underline">
          activity log
        </Link>
        .
      </p>
    </div>
  );
}

/** Which integration options ImaraPay gives this business. The API refuses the others. */
function IntegrationOptions({ id, current, canEdit, onSaved }: { id: string; current: string[]; canEdit: boolean; onSaved: () => Promise<unknown> | void }) {
  const [picked, setPicked] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const changed = [...picked].sort().join() !== [...current].sort().join();

  const toggle = (key: string) => {
    setSaved(false);
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  };

  async function save() {
    setSaving(true);
    setError("");
    try {
      await adminApi(`/merchants/${id}`, { method: "PATCH", body: { integrations: picked } });
      await onSaved();
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Integration options"
        description="What this business can use to take payments. Anything not ticked is refused, and every transaction shows which option it came through."
        action={
          canEdit ? (
            <Button size="sm" onClick={save} loading={saving} disabled={!changed || !picked.length}>
              Save
            </Button>
          ) : null
        }
      />
      <div className="grid gap-3 px-5 py-4 sm:px-6 lg:grid-cols-3">
        {Object.entries(INTEGRATIONS).map(([key, o]) => {
          const on = picked.includes(key);
          return (
            <label
              key={key}
              className={`flex items-start gap-3 rounded-lg border p-4 transition ${canEdit ? "cursor-pointer" : "cursor-default"} ${on ? "border-navy-900 bg-navy-50/50 ring-1 ring-navy-900" : "border-ink-200 hover:border-ink-300"}`}
            >
              <input type="checkbox" checked={on} disabled={!canEdit} onChange={() => toggle(key)} className="mt-0.5 h-4 w-4 shrink-0 accent-navy-900" />
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-medium text-ink-900">
                  {o.label}
                  <Badge tone={on ? "green" : "gray"}>{on ? "On" : "Off"}</Badge>
                </span>
                <span className="mt-1 block text-[13px] leading-5 text-ink-500">{o.body}</span>
              </span>
            </label>
          );
        })}
      </div>
      {!picked.length ? <p className="px-5 pb-4 text-sm text-amber-700 sm:px-6">Give the business at least one option.</p> : null}
      {error ? <div className="px-5 pb-4 sm:px-6"><Alert>{error}</Alert></div> : null}
      {saved && !changed ? <p className="px-5 pb-4 text-sm text-green-700 sm:px-6">Saved. The business can now use only what&apos;s ticked.</p> : null}
    </Card>
  );
}

