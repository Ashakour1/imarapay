"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { API_URL } from "@/lib/api";
import type { ApiKey } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Spinner } from "@/components/ui";

export default function ApiKeysPage() {
  const { me, refresh } = useSession();
  const verified = me.merchant.kybStatus === "approved" && me.merchant.status === "active";
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<ApiKey | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<ApiKey | null>(null);

  const load = useCallback(async () => setKeys((await api<{ data: ApiKey[] }>("/api-keys")).data), []);
  useEffect(() => {
    api<{ data: ApiKey[] }>("/api-keys")
      .then((r) => setKeys(r.data))
      .catch((e) => setError(e.message));
  }, []);

  async function revoke(key: ApiKey) {
    setError("");
    try {
      await api(`/api-keys/${key.id}/revoke`, { method: "POST" });
      setConfirmRevoke(null);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (me.user.role === "viewer") return <Alert tone="blue">Viewers can&apos;t see API keys. Ask an owner or admin for developer access.</Alert>;

  return (
    <>
      <PageHeader
        title="API keys"
        description="Your server uses these keys to call the ImaraPay API. Keep them secret and never put them in a website or mobile app."
        action={<Button onClick={() => setCreating(true)}>Create key</Button>}
      />

      <div className="grid gap-6">
        {!verified ? (
          <Alert tone="amber">You can create test keys now. Live keys unlock once your business is verified.</Alert>
        ) : null}
        {error ? <Alert>{error}</Alert> : null}

        <Card>
          <CardHeader title="Secret keys" />
          {!keys ? (
            <Spinner />
          ) : keys.length === 0 ? (
            <EmptyState
              title="No API keys yet"
              body="Create a test key to try payments in the sandbox. No real money moves in test mode."
              action={<Button onClick={() => setCreating(true)}>Create test key</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-ink-100 text-xs text-ink-500">
                  <tr>
                    <th className="px-5 py-3 font-medium sm:px-6">Name</th>
                    <th className="px-3 py-3 font-medium">Key</th>
                    <th className="px-3 py-3 font-medium">Created</th>
                    <th className="px-3 py-3 font-medium">Last used</th>
                    <th className="px-5 py-3 sm:px-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {keys.map((k) => (
                    <tr key={k.id} className={k.revokedAt ? "text-ink-400" : ""}>
                      <td className="px-5 py-3.5 sm:px-6">
                        <span className="flex items-center gap-2">
                          <span className={`font-medium ${k.revokedAt ? "" : "text-ink-900"}`}>{k.name}</span>
                          <Badge tone={k.mode === "live" ? "green" : "amber"}>{k.mode === "live" ? "Live" : "Test"}</Badge>
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs">{k.prefix}••••••••</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">{formatDate(k.createdAt)}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">{formatDate(k.lastUsedAt, true)}</td>
                      <td className="px-5 py-3.5 text-right sm:px-6">
                        {k.revokedAt ? (
                          <Badge>Revoked</Badge>
                        ) : (
                          <Button variant="danger" size="sm" onClick={() => setConfirmRevoke(k)}>
                            Revoke
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Try it" description="Charge a customer with one request. Use a test key; the phone's last four digits pick the sandbox outcome." />
        <pre className="overflow-x-auto rounded-b-2xl bg-navy-950 p-5 font-mono text-[12.5px] leading-relaxed text-ink-200">
{`curl ${API_URL}/v1/transactions \\
  -H "Authorization: Bearer sk_test_…" \\
  -H "Idempotency-Key: order-1042" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 2500,
    "currency": "USD",
    "method": "evc_plus",
    "customer": { "phone": "+252615551234" },
    "reference": "order-1042"
  }'

# Sandbox phone endings: 0001 not enough money · 0002 customer cancels · 0003 no answer (expires)
# Anything else succeeds about 4 seconds later.`}
        </pre>
      </Card>

      <CreateKeyModal
        open={creating}
        verified={verified}
        onClose={() => setCreating(false)}
        onCreated={async (key) => {
          setCreating(false);
          setCreated(key);
          await Promise.all([load(), refresh()]);
        }}
      />

      <Modal open={Boolean(created)} title="Copy your secret key" onClose={() => setCreated(null)}>
        {created ? <SecretReveal apiKey={created} onDone={() => setCreated(null)} /> : null}
      </Modal>

      <Modal open={Boolean(confirmRevoke)} title="Revoke this key?" onClose={() => setConfirmRevoke(null)}>
        <p className="text-sm text-ink-600">
          Any server using <span className="font-mono text-ink-900">{confirmRevoke?.prefix}••••</span> stops working straight away. This can&apos;t be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmRevoke(null)}>
            Keep key
          </Button>
          <Button variant="danger" onClick={() => confirmRevoke && revoke(confirmRevoke)}>
            Revoke key
          </Button>
        </div>
      </Modal>
    </>
  );
}

function CreateKeyModal({
  open,
  verified,
  onClose,
  onCreated,
}: {
  open: boolean;
  verified: boolean;
  onClose: () => void;
  onCreated: (k: ApiKey) => void;
}) {
  const [mode, setMode] = useState<"test" | "live">("test");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") || "Default key");
    setBusy(true);
    setError("");
    try {
      onCreated(await api<ApiKey>("/api-keys", { method: "POST", body: { name, mode } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Create API key" onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-5">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Name" hint="So you can tell keys apart, for example “Backend” or “Staging”.">
          {(id) => <Input id={id} name="name" placeholder="Backend" maxLength={60} />}
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-800">Mode</legend>
          {(
            [
              ["test", "Test", "Sandbox only. No real money moves."],
              ["live", "Live", verified ? "Real payments from real customers." : "Available after verification."],
            ] as const
          ).map(([value, label, hint]) => {
            const disabled = value === "live" && !verified;
            return (
              <label
                key={value}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
                  mode === value ? "border-brand-600 bg-brand-50/50" : "border-ink-200"
                } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
              >
                <input type="radio" name="mode" value={value} checked={mode === value} disabled={disabled} onChange={() => setMode(value)} className="mt-0.5 accent-brand-600" />
                <span>
                  <span className="block text-sm font-medium text-ink-900">{label}</span>
                  <span className="block text-sm text-ink-500">{hint}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create key
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SecretReveal({ apiKey, onDone }: { apiKey: ApiKey; onDone: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(apiKey.secret ?? "");
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Alert tone="amber">This is the only time you&apos;ll see this key. Store it in your server&apos;s secrets manager now.</Alert>
      <div className="flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-[13px] break-all text-ink-900 select-all">{apiKey.secret}</code>
        <Button variant="secondary" size="sm" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <div className="flex justify-end">
        <Button onClick={onDone}>I&apos;ve saved it</Button>
      </div>
    </div>
  );
}
