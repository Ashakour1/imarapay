"use client";

import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, Input, PageHeader, Select, Spinner, type Tone } from "@/components/ui";

type EmailRow = {
  id: string;
  toEmail: string;
  subject: string;
  template: string;
  status: "pending" | "sent" | "logged" | "failed";
  attempts: number;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
  merchantName: string | null;
};
type EmailFull = EmailRow & { html: string; textBody: string };

const TEMPLATES: Record<string, string> = {
  invite: "Invite",
  password_reset: "Password reset",
  receipt: "Receipt",
  kyb_approved: "Business approved",
  kyb_rejected: "Business rejected",
};
const STATUS: Record<EmailRow["status"], { label: string; tone: Tone }> = {
  pending: { label: "Queued", tone: "amber" },
  sent: { label: "Sent", tone: "green" },
  logged: { label: "Logged only", tone: "blue" },
  failed: { label: "Failed", tone: "red" },
};

export default function EmailsPage() {
  const [q, setQ] = useState("");
  const [template, setTemplate] = useState("");
  const [rows, setRows] = useState<EmailRow[] | null>(null);
  const [delivery, setDelivery] = useState<"smtp" | "log_only" | null>(null);
  const [open, setOpen] = useState<EmailFull | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (template) p.set("template", template);
      adminApi<{ data: EmailRow[]; delivery: "smtp" | "log_only" }>(`/emails?${p}`)
        .then((r) => {
          setRows(r.data);
          setDelivery(r.delivery);
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [q, template]);

  async function show(id: string) {
    setError("");
    try {
      setOpen(await adminApi<EmailFull>(`/emails/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Emails" description="Every email the platform sends: invites, password resets, receipts and verification results." />
      <div className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        {delivery === "log_only" ? (
          <Alert tone="amber">
            No mail server is set up (SMTP_URL), so emails are only logged here, not delivered. Open one to copy its link for the person while testing.
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label="Type" value={template} onChange={(e) => setTemplate(e.target.value)} className="h-9 w-48!">
            <option value="">All types</option>
            {Object.entries(TEMPLATES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <div className="ml-auto w-full sm:w-72">
            <Input aria-label="Search emails" placeholder="Search recipient or subject" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <Card className="self-start">
            {!rows ? (
              <Spinner />
            ) : rows.length === 0 ? (
              <EmptyState title="No emails yet" body="Emails show up here as soon as the platform sends them." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {rows.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => show(e.id)} className={`block w-full px-5 py-3.5 text-left hover:bg-ink-50 ${open?.id === e.id ? "bg-ink-50" : ""}`}>
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-900">{e.toEmail}</span>
                        <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge>
                      </div>
                      <div className="mt-0.5 truncate text-sm text-ink-600">{e.subject}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-500">
                        <span>{TEMPLATES[e.template] ?? e.template}</span>
                        {e.merchantName ? <span>{e.merchantName}</span> : null}
                        <span>{formatDate(e.createdAt, true)}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="self-start">
            {!open ? (
              <EmptyState title="Pick an email" body="See exactly what the person received." />
            ) : (
              <div>
                <div className="border-b border-ink-100 px-5 py-4">
                  <div className="text-sm font-semibold text-ink-900">{open.subject}</div>
                  <div className="mt-1 text-xs text-ink-500">
                    To {open.toEmail} · {formatDate(open.createdAt, true)}
                    {open.status === "sent" && open.sentAt ? ` · delivered ${formatDate(open.sentAt, true)}` : open.status === "logged" ? " · logged, not delivered" : ""}
                  </div>
                  {open.error ? <div className="mt-2 text-xs text-red-700">{open.error}</div> : null}
                </div>
                {/* Sandboxed: the email's own HTML never runs scripts or touches this page. */}
                <iframe title="Email preview" sandbox="" srcDoc={open.html} className="h-[520px] w-full bg-white" />
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
