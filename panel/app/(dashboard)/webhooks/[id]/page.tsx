"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { EVENT_LABELS, type Delivery, type Endpoint } from "@/lib/webhooks";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Modal, Spinner } from "@/components/ui";

type Detail = { endpoint: Endpoint; deliveries: Delivery[] };

const deliveryTone = { succeeded: "green", pending: "amber", failed: "red" } as const;

const verifySample = `import crypto from "node:crypto";

// Use the raw request body (not parsed JSON) to check the signature.
export function verifyImaraPay(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // older than 5 minutes
  const expected = crypto.createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}

// Express example
app.post("/webhooks/imarapay", express.raw({ type: "application/json" }), (req, res) => {
  const ok = verifyImaraPay(req.body.toString(), req.header("imara-signature"), process.env.IMARAPAY_WEBHOOK_SECRET);
  if (!ok) return res.status(400).end();
  const event = JSON.parse(req.body);
  if (event.type === "transaction.succeeded") {
    // mark order event.data.object.reference as paid
  }
  res.status(200).end(); // answer fast, do slow work afterwards
});`;

export default function WebhookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = useCallback(async () => setD(await api<Detail>(`/webhooks/${id}`)), [id]);
  useEffect(() => {
    api<Detail>(`/webhooks/${id}`)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [id]);

  async function act(fn: () => Promise<unknown>, message?: string) {
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
      if (message) setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!d) return error ? <Alert>{error}</Alert> : <Spinner />;
  const w = d.endpoint;

  return (
    <>
      <Link href="/webhooks" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
        Webhooks
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-mono text-lg font-semibold text-ink-900">{w.url}</h1>
            <Badge tone={w.mode === "live" ? "green" : "amber"}>{w.mode === "live" ? "Live" : "Test"}</Badge>
            {!w.enabled ? <Badge>Disabled</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-ink-500">
            {w.description ? `${w.description} · ` : ""}
            {w.events.includes("*") ? "All events" : w.events.join(", ")} · added {formatDate(w.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            loading={testing}
            onClick={async () => {
              setTesting(true);
              setError("");
              setNotice("");
              try {
                const r = await api<{ status: string; last_status_code: number | null; last_error: string | null; last_duration_ms: number }>(`/webhooks/${id}/test`, { method: "POST", body: {} });
                await load();
                if (r.status === "succeeded") setNotice(`Test event delivered: your server answered ${r.last_status_code} in ${r.last_duration_ms} ms.`);
                else setError(`Test event failed: ${r.last_error ?? `HTTP ${r.last_status_code}`}. We'll keep retrying it.`);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setTesting(false);
              }
            }}
          >
            Send test event
          </Button>
          <Button variant="secondary" onClick={() => act(() => api(`/webhooks/${id}`, { method: "PATCH", body: { enabled: !w.enabled } }), w.enabled ? "Endpoint disabled." : "Endpoint enabled.")}>
            {w.enabled ? "Disable" : "Enable"}
          </Button>
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        </div>
      </div>

      <div className="mb-6 grid gap-3">
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="green">{notice}</Alert> : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="self-start">
          <CardHeader title="Recent deliveries" description="The last 50 events sent to this endpoint." />
          {d.deliveries.length === 0 ? (
            <EmptyState title="Nothing sent yet" body="Send a test event, or make a payment in this mode, to see deliveries here." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {d.deliveries.map((x) => (
                <li key={x.id}>
                  <button onClick={() => setOpen(open === x.id ? null : x.id)} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left hover:bg-ink-50/70 sm:px-6">
                    <Badge tone={deliveryTone[x.status]}>{x.status === "pending" ? (x.attempts ? "Retrying" : "Queued") : x.status === "succeeded" ? "Delivered" : "Failed"}</Badge>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[13px] text-ink-900">{x.event_type}</span>
                      <span className="block truncate text-xs text-ink-500">{EVENT_LABELS[x.event_type] ?? ""}</span>
                    </span>
                    <span className="text-xs text-ink-500 tabular-nums">
                      {x.last_status_code ? `HTTP ${x.last_status_code}` : x.last_error ? "No response" : "—"}
                      {x.attempts > 1 ? ` · ${x.attempts} tries` : ""}
                    </span>
                    <span className="text-xs text-ink-400">{formatDate(x.created_at, true)}</span>
                  </button>
                  {open === x.id ? (
                    <div className="grid gap-3 bg-ink-50/60 px-5 py-4 text-sm sm:px-6">
                      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Event</dt>
                          <dd className="font-mono text-xs text-ink-900">{x.event_id}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Response time</dt>
                          <dd className="text-ink-900">{x.last_duration_ms !== null ? `${x.last_duration_ms} ms` : "—"}</dd>
                        </div>
                        {x.status === "pending" && x.attempts ? (
                          <div className="flex justify-between gap-3">
                            <dt className="text-ink-500">Next try</dt>
                            <dd className="text-ink-900">{formatDate(x.next_attempt_at, true)}</dd>
                          </div>
                        ) : null}
                        {x.last_error ? (
                          <div className="flex justify-between gap-3 sm:col-span-2">
                            <dt className="text-ink-500">Error</dt>
                            <dd className="text-red-700">{x.last_error}</dd>
                          </div>
                        ) : null}
                      </dl>
                      <div>
                        <p className="mb-1 text-xs font-medium text-ink-500">What we sent</p>
                        <pre className="max-h-64 overflow-auto rounded-lg bg-white p-3 font-mono text-[11.5px] text-ink-800 ring-1 ring-ink-100">
                          {JSON.stringify({ id: x.event_id, type: x.event_type, data: x.event_data }, null, 2)}
                        </pre>
                      </div>
                      {x.last_response ? (
                        <div>
                          <p className="mb-1 text-xs font-medium text-ink-500">Your server replied</p>
                          <pre className="max-h-32 overflow-auto rounded-lg bg-white p-3 font-mono text-[11.5px] text-ink-800 ring-1 ring-ink-100">{x.last_response}</pre>
                        </div>
                      ) : null}
                      {x.status !== "succeeded" ? (
                        <div>
                          <Button size="sm" variant="secondary" onClick={() => act(() => api(`/webhook-deliveries/${x.id}/retry`, { method: "POST", body: {} }), "Sending again now.")}>
                            Send again now
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title="Signing secret" description="Check every request's Imara-Signature header with this." />
            <div className="grid gap-3 px-5 py-4 sm:px-6">
              <code className="rounded-lg bg-ink-50 px-3 py-2 font-mono text-xs break-all text-ink-900 ring-1 ring-ink-100">{secret ?? "whsec_••••••••••••••••••••••••"}</code>
              <div className="flex flex-wrap gap-2">
                {secret ? (
                  <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(secret).catch(() => {})}>
                    Copy
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => api<{ secret: string }>(`/webhooks/${id}/secret`).then((r) => setSecret(r.secret)).catch((e) => setError(e.message))}>
                    Reveal
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    api<{ secret: string }>(`/webhooks/${id}/roll-secret`, { method: "POST", body: {} })
                      .then((r) => {
                        setSecret(r.secret);
                        setNotice("New secret created. Update it on your server now: the old one no longer works.");
                      })
                      .catch((e) => setError(e.message))
                  }
                >
                  Roll secret
                </Button>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Check the signature" description="Node.js example" />
            <pre className="max-h-[420px] overflow-auto rounded-b-2xl bg-navy-950 p-4 font-mono text-[11px] leading-relaxed text-ink-200">{verifySample}</pre>
          </Card>
        </div>
      </div>

      <Modal open={confirmDelete} title="Delete this endpoint?" onClose={() => setConfirmDelete(false)}>
        <p className="text-sm text-ink-600">Events stop being sent to {w.url} straight away. Its delivery history is deleted too.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await api(`/webhooks/${id}`, { method: "DELETE" });
              router.push("/webhooks");
            }}
          >
            Delete endpoint
          </Button>
        </div>
      </Modal>
    </>
  );
}
