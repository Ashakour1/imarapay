"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { API_URL } from "@/lib/api";
import type { ApiKey } from "@/lib/types";
import { INTEGRATIONS } from "@/lib/money";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Modal, PageHeader, Spinner } from "@/components/ui";
import { CreateKeyModal, SecretReveal } from "@/components/api-key-modals";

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
        {/* What ImaraPay gave this business. Only ImaraPay staff can change it. */}
        <Card>
          <CardHeader title="Your integration options" description="How your business can take payments. To add an option, contact ImaraPay." />
          <div className="grid gap-3 px-5 py-4 sm:px-6 lg:grid-cols-3">
            {Object.entries(INTEGRATIONS).map(([key, o]) => {
              const on = me.merchant.integrations?.includes(key);
              return (
                <div key={key} className={`rounded-lg border p-4 ${on ? "border-ink-200" : "border-dashed border-ink-200 bg-ink-50/60"}`}>
                  <p className="flex items-center gap-2 text-sm font-medium text-ink-900">
                    {o.label}
                    <Badge tone={on ? "green" : "gray"}>{on ? "Active" : "Not included"}</Badge>
                  </p>
                  <p className={`mt-1 text-[13px] leading-5 ${on ? "text-ink-500" : "text-ink-400"}`}>{o.body}</p>
                </div>
              );
            })}
          </div>
        </Card>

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
{`curl ${API_URL}/v1/payments \\
  -H "Authorization: Bearer sk_test_…" \\
  -H "Idempotency-Key: order-1042" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 25.00,
    "currency": "USD",
    "method": "evc_plus",
    "phone": "+252615551234",
    "reference": "order-1042"
  }'

# amount is in dollars: 0.10 = 10 cents, 25 = $25.00

# Sandbox phone endings: 0001 not enough money · 0002 customer cancels · 0003 no answer (expires)
# Anything else succeeds about 4 seconds later.`}
        </pre>
      </Card>

      <CreateKeyModal
        open={creating}
        verified={verified}
        create={(body) => api<ApiKey>("/api-keys", { method: "POST", body })}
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
