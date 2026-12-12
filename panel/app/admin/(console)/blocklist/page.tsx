"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/admin/confirm";
import { Segmented } from "@/components/admin/page-parts";

type Kind = "phone" | "email" | "ip";
type Block = { id: string; kind: Kind; label: string; note: string | null; createdByName: string | null; createdAt: string };

const KINDS: Record<Kind, { label: string; placeholder: string; effect: string }> = {
  phone: { label: "Phone", placeholder: "+252 61 234 5678", effect: "Can't pay any business" },
  email: { label: "Email", placeholder: "someone@example.com", effect: "Can't pay or sign up" },
  ip: { label: "IP address", placeholder: "102.68.17.4", effect: "Can't pay on a checkout page or sign up" },
};

export default function BlocklistPage() {
  const { me } = useAdmin();
  const canEdit = me.role === "super_admin" || me.role === "compliance";
  const [rows, setRows] = useState<Block[] | null>(null);
  const [kind, setKind] = useState<Kind>("phone");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Block | null>(null);

  const load = useCallback(() => adminApi<{ data: Block[] }>("/blocklist").then((r) => setRows(r.data)), []);
  useEffect(() => {
    adminApi<{ data: Block[] }>("/blocklist")
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  }, []);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await adminApi("/blocklist", { method: "POST", body: { kind, value: String(f.get("value")).trim(), note: String(f.get("note") ?? "").trim() || undefined } });
      form.reset();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Blocklist" description="Phone numbers, emails and IP addresses that can't pay through ImaraPay or open an account. Use it for fraud and chargebacks." />

      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}

        {canEdit ? (
          <Card>
            <CardHeader title="Block something" description={`${KINDS[kind].effect}. Only a fingerprint of it is saved, with a label you can recognise.`} />
            <form onSubmit={add} className="grid gap-4 px-5 py-5 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
              <div className="grid gap-1.5">
                <span className="text-sm font-medium text-ink-800">What</span>
                <Segmented label="What to block" value={kind} onChange={setKind} options={(Object.keys(KINDS) as Kind[]).map((k) => ({ value: k, label: KINDS[k].label }))} />
              </div>
              <Field label={KINDS[kind].label}>{(id) => <Input id={id} name="value" required placeholder={KINDS[kind].placeholder} key={kind} />}</Field>
              <Field label="Why (optional)">{(id) => <Input id={id} name="note" maxLength={300} placeholder="Chargeback on 3 businesses" />}</Field>
              <Button type="submit" variant="danger" loading={busy}>
                Block
              </Button>
            </form>
          </Card>
        ) : null}

        <Card>
          <CardHeader title={rows ? `${rows.length} blocked` : "Blocked"} />
          {!rows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState title="Nothing blocked" body="Blocked phones, emails and IPs show up here." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {rows.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
                  <Badge tone="red">{KINDS[b.kind].label}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm text-ink-900">{b.label}</span>
                    <span className="block truncate text-xs text-ink-500">
                      {b.note ? `${b.note} · ` : ""}by {b.createdByName ?? "staff"} on {formatDate(b.createdAt)}
                    </span>
                  </span>
                  {canEdit ? (
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(b)}>
                      Unblock
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(removing)}
        title={`Unblock ${removing?.label ?? ""}?`}
        confirmLabel="Unblock"
        danger={false}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await adminApi(`/blocklist/${removing!.id}`, { method: "DELETE" });
          setRemoving(null);
          await load();
        }}
      >
        It can pay and sign up again straight away.
      </ConfirmDialog>
    </>
  );
}
