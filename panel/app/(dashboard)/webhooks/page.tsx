"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useMode } from "@/lib/mode";
import { useSession } from "@/lib/session";

import { EVENT_LABELS, type Endpoint } from "@/lib/webhooks";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Spinner } from "@/components/ui";

export default function WebhooksPage() {
  const router = useRouter();
  const { me } = useSession();
  const { mode } = useMode();
  const [rows, setRows] = useState<Endpoint[] | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<Endpoint | null>(null);

  useEffect(() => {
    api<{ data: Endpoint[]; event_types: string[] }>("/webhooks")
      .then((r) => {
        setRows(r.data);
        setTypes(r.event_types);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (me.user.role === "viewer") return <Alert tone="blue">Viewers can&apos;t manage webhooks. Ask an owner or admin for developer access.</Alert>;

  const shown = rows?.filter((r) => r.mode === mode) ?? null;

  return (
    <>
      <PageHeader
        title="Webhooks"
        description="ImaraPay sends a signed message to your server the moment a payment succeeds, fails, expires or is refunded. No need to keep checking."
        action={<Button onClick={() => setAdding(true)}>Add endpoint</Button>}
      />
      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        <Card>
          {!shown ? (
            <Spinner />
          ) : shown.length === 0 ? (
            <EmptyState
              title={`No ${mode} endpoints yet`}
              body="Add the URL on your server that should receive events, for example https://yourshop.so/webhooks/imarapay."
              action={<Button onClick={() => setAdding(true)}>Add endpoint</Button>}
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {shown.map((w) => (
                <li key={w.id}>
                  <Link href={`/webhooks/${w.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4 hover:bg-ink-50/70 sm:px-6">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${!w.enabled ? "bg-ink-300" : w.failed_7d || w.retrying ? "bg-amber-500" : "bg-brand-500"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-sm text-ink-900">{w.url}</span>
                      <span className="block truncate text-xs text-ink-500">
                        {w.description ? `${w.description} · ` : ""}
                        {w.events.includes("*") ? "All events" : w.events.map((e) => EVENT_LABELS[e] ?? e).join(", ")}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-ink-500">
                      {!w.enabled ? <Badge>Disabled</Badge> : null}
                      {w.retrying ? <Badge tone="amber">{w.retrying} retrying</Badge> : null}
                      {w.failed_7d ? <Badge tone="red">{w.failed_7d} failed</Badge> : null}
                      <span className="tabular-nums">{w.sent_7d} sent this week</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="grid gap-4 px-5 py-5 text-sm text-ink-600 sm:grid-cols-3 sm:px-6">
            <div>
              <p className="font-semibold text-ink-900">Signed</p>
              <p className="mt-1">Every request has an Imara-Signature header. Check it with your endpoint&apos;s secret so you only trust real events.</p>
            </div>
            <div>
              <p className="font-semibold text-ink-900">Retried</p>
              <p className="mt-1">If your server is down or doesn&apos;t answer with a 2xx status, we retry after 1 minute, 5 minutes, 30 minutes and up to 24 hours.</p>
            </div>
            <div>
              <p className="font-semibold text-ink-900">Answer fast</p>
              <p className="mt-1">Reply 200 within 10 seconds, then do slow work afterwards. Use the event id to ignore duplicates.</p>
            </div>
          </div>
        </Card>
      </div>

      <AddEndpointModal
        open={adding}
        mode={mode}
        types={types}
        onClose={() => setAdding(false)}
        onCreated={(w) => {
          setAdding(false);
          setCreated(w);
        }}
      />
      <Modal open={Boolean(created)} title="Copy your signing secret" onClose={() => created && router.push(`/webhooks/${created.id}`)}>
        {created ? (
          <div className="grid gap-4">
            <p className="text-sm text-ink-600">Use this secret on your server to check that each webhook really came from ImaraPay. You can reveal it again later on the endpoint&apos;s page.</p>
            <code className="rounded-xl bg-ink-50 px-3 py-2.5 font-mono text-[13px] break-all text-ink-900 ring-1 ring-ink-200 select-all">{created.secret}</code>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => navigator.clipboard.writeText(created.secret ?? "").catch(() => {})}>
                Copy
              </Button>
              <Button onClick={() => router.push(`/webhooks/${created.id}`)}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function AddEndpointModal({
  open,
  mode,
  types,
  onClose,
  onCreated,
}: {
  open: boolean;
  mode: "test" | "live";
  types: string[];
  onClose: () => void;
  onCreated: (w: Endpoint) => void;
}) {
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!all && !picked.length) return setError("Pick at least one event, or choose all events.");
    setBusy(true);
    setError("");
    try {
      onCreated(
        await api<Endpoint>("/webhooks", {
          method: "POST",
          body: { url: String(f.get("url")).trim(), mode, description: String(f.get("description") || "").trim() || undefined, events: all ? ["*"] : picked },
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={`Add ${mode} endpoint`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Endpoint URL" hint={mode === "live" ? "Must start with https://" : "In test mode http:// works too, e.g. a tunnel to your laptop."}>
          {(id) => <Input id={id} name="url" type="url" required placeholder="https://yourshop.so/webhooks/imarapay" />}
        </Field>
        <Field label="Description (optional)">{(id) => <Input id={id} name="description" placeholder="Main shop server" maxLength={200} />}</Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-ink-800">Events to send</legend>
          <label className="flex items-center gap-2 text-sm text-ink-800">
            <input type="radio" checked={all} onChange={() => setAll(true)} className="accent-navy-700" />
            All events
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-800">
            <input type="radio" checked={!all} onChange={() => setAll(false)} className="accent-navy-700" />
            Only selected events
          </label>
          {!all ? (
            <div className="ml-6 grid gap-1.5">
              {types.map((t) => (
                <label key={t} className="flex items-center gap-2 text-sm text-ink-700">
                  <input
                    type="checkbox"
                    checked={picked.includes(t)}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, t] : picked.filter((x) => x !== t))}
                    className="accent-navy-700"
                  />
                  <span className="font-mono text-xs">{t}</span>
                  <span className="text-ink-500">{EVENT_LABELS[t]}</span>
                </label>
              ))}
            </div>
          ) : null}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add endpoint
          </Button>
        </div>
      </form>
    </Modal>
  );
}

