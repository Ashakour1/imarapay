"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Spinner, type Tone } from "@/components/ui";
import { ConfirmDialog } from "@/components/admin/confirm";

type Status = "new" | "in_progress" | "done";
type Message = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  company: string | null;
  country: string | null;
  volume: string | null;
  message: string;
  status: Status;
  staff_note: string | null;
  assigned_to: string | null;
  assigned_name: string | null;
  created_at: string;
  updated_at: string;
};

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "amber" },
  in_progress: { label: "In progress", tone: "blue" },
  done: { label: "Done", tone: "green" },
};

const tabs: { key: Status | ""; label: string }[] = [
  { key: "new", label: "New" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
  { key: "", label: "All" },
];

export default function MessagesPage() {
  const { me, refreshStats } = useAdmin();
  const [tab, setTab] = useState<Status | "">("new");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Message[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<Status, number>>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<Message | null>(null);

  const query = useCallback(() => {
    const p = new URLSearchParams();
    if (tab) p.set("status", tab);
    if (q.trim()) p.set("q", q.trim());
    return `/messages?${p}`;
  }, [tab, q]);

  const load = useCallback(async () => {
    const r = await adminApi<{ data: Message[]; counts: Partial<Record<Status, number>> }>(query());
    setRows(r.data);
    setCounts(r.counts);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      adminApi<{ data: Message[]; counts: Partial<Record<Status, number>> }>(query())
        .then((r) => {
          setRows(r.data);
          setCounts(r.counts);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  async function update(id: string, body: Record<string, unknown>) {
    setError("");
    try {
      await adminApi(`/messages/${id}`, { method: "PATCH", body });
      await Promise.all([load(), refreshStats()]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const current = rows?.find((m) => m.id === selected) ?? null;

  return (
    <>
      <PageHeader title="Messages" description="What people send through the contact form on the website. Reply by email, then mark it done." />
      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-xl bg-white p-1 ring-1 ring-ink-100">
            {tabs.map((t) => (
              <button
                key={t.key || "all"}
                onClick={() => {
                  setTab(t.key);
                  setSelected(null);
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === t.key ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"}`}
              >
                {t.label}
                {t.key && counts[t.key] ? <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === t.key ? "bg-white/20" : "bg-ink-100"}`}>{counts[t.key]}</span> : null}
              </button>
            ))}
          </div>
          <div className="ml-auto w-full sm:w-72">
            <Input aria-label="Search messages" placeholder="Search name, email, company or text" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <Card className="self-start">
            {!rows ? (
              <Spinner />
            ) : rows.length === 0 ? (
              <EmptyState title={tab === "new" ? "No new messages" : "Nothing here"} body="Messages from the website's contact page show up here." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {rows.map((m) => (
                  <li key={m.id}>
                    <button
                      onClick={() => setSelected(m.id)}
                      className={`grid w-full gap-1 px-5 py-3.5 text-left transition-colors sm:px-6 ${selected === m.id ? "bg-navy-50/60" : "hover:bg-ink-50/70"}`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className={`truncate text-sm ${m.status === "new" ? "font-semibold text-ink-900" : "font-medium text-ink-800"}`}>
                          {m.first_name} {m.last_name}
                          {m.company ? <span className="font-normal text-ink-500"> · {m.company}</span> : null}
                        </span>
                        <span className="shrink-0 text-xs text-ink-400">{formatDate(m.created_at)}</span>
                      </span>
                      <span className="line-clamp-1 text-sm text-ink-500">{m.message}</span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                        {m.assigned_name ? <span className="text-xs text-ink-400">{m.assigned_name}</span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="self-start">
            {!current ? (
              <EmptyState title="Select a message" body="Pick a message on the left to read it and reply." />
            ) : (
              <MessageDetail
                key={current.id}
                m={current}
                meId={me.id}
                canDelete={me.role === "super_admin"}
                onUpdate={(body) => update(current.id, body)}
                onDelete={() => setDeleting(current)}
              />
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this message?"
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await adminApi(`/messages/${deleting.id}`, { method: "DELETE" });
          setDeleting(null);
          setSelected(null);
          await Promise.all([load(), refreshStats()]);
        }}
      >
        {deleting ? `The message from ${deleting.first_name} ${deleting.last_name} (${deleting.email}) is removed permanently.` : ""}
      </ConfirmDialog>
    </>
  );
}

function MessageDetail({
  m,
  meId,
  canDelete,
  onUpdate,
  onDelete,
}: {
  m: Message;
  meId: string;
  canDelete: boolean;
  onUpdate: (body: Record<string, unknown>) => Promise<void>;
  onDelete: () => void;
}) {
  const [note, setNote] = useState(m.staff_note ?? "");
  const [copied, setCopied] = useState(false);
  const mine = m.assigned_to === meId;
  const subject = encodeURIComponent("Re: your message to ImaraPay");

  return (
    <div className="grid gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink-900">
            {m.first_name} {m.last_name}
          </h2>
          <p className="text-sm text-ink-500">{formatDate(m.created_at, true)}</p>
        </div>
        <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
      </div>

      <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-ink-50/70 p-4 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-xs text-ink-500">Email</dt>
          <dd className="flex flex-wrap items-center gap-2 text-ink-900">
            <span className="break-all">{m.email}</span>
            <button
              onClick={() => navigator.clipboard.writeText(m.email).then(() => setCopied(true)).catch(() => {})}
              className="rounded-md px-1.5 py-0.5 text-xs font-medium text-navy-700 hover:bg-white"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Company</dt>
          <dd className="text-ink-900">{m.company ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Country</dt>
          <dd className="text-ink-900">{m.country ?? "—"}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-ink-500">Expected monthly volume</dt>
          <dd className="text-ink-900">{m.volume ?? "—"}</dd>
        </div>
      </dl>

      <p className="text-[15px] leading-7 whitespace-pre-wrap text-ink-800">{m.message}</p>

      <div className="flex flex-wrap gap-2">
        <a
          href={`mailto:${m.email}?subject=${subject}`}
          className="inline-flex h-10 items-center rounded-lg bg-navy-800 px-4 text-sm font-medium text-white hover:bg-navy-900"
        >
          Reply by email
        </a>
        <Button variant="secondary" onClick={() => onUpdate({ assign_to_me: !mine })}>
          {mine ? "Unassign me" : "Assign to me"}
        </Button>
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium text-ink-800">Status</p>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <button
              key={s}
              onClick={() => s !== m.status && onUpdate({ status: s })}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${m.status === s ? "border-navy-600 bg-navy-50 text-navy-900" : "border-ink-200 text-ink-600 hover:border-ink-300"}`}
            >
              {STATUS[s].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor="staff-note" className="text-sm font-medium text-ink-800">
          Internal note
        </label>
        <textarea
          id="staff-note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Only staff see this, e.g. “Called them, demo booked for Monday”."
          className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          {m.assigned_name ? <span className="text-xs text-ink-500">Assigned to {m.assigned_name}</span> : <span />}
          <span className="flex gap-2">
            {canDelete ? (
              <Button variant="ghost" size="sm" onClick={onDelete}>
                Delete
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" disabled={note === (m.staff_note ?? "")} onClick={() => onUpdate({ staff_note: note.trim() || null })}>
              Save note
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}
