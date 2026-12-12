"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { DOC_TYPES, canManage, formatBytes, formatDate } from "@/lib/format";
import type { DocType, KybDocument, KybStatus } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, PageHeader, Spinner } from "@/components/ui";

type KybData = { kybStatus: KybStatus; required: DocType[]; documents: KybDocument[] };

const banner: Record<KybStatus, { tone: "blue" | "amber" | "green" | "red"; text: string }> = {
  not_started: { tone: "amber", text: "Upload the documents below, then submit them for review. You can use test keys meanwhile." },
  submitted: { tone: "blue", text: "Your documents are in review. We usually reply within 2 business days." },
  approved: { tone: "green", text: "Your business is verified. Live payments are switched on." },
  rejected: { tone: "red", text: "Some documents need changes. Check the notes below, upload new copies and submit again." },
};

const docTone = { pending: "gray", approved: "green", rejected: "red" } as const;

export default function VerificationPage() {
  const { me, refresh } = useSession();
  const manager = canManage(me.user.role);
  const [data, setData] = useState<KybData | null>(null);
  const [error, setError] = useState("");
  const [busyType, setBusyType] = useState<DocType | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => setData(await api<KybData>("/kyb")), []);
  useEffect(() => {
    api<KybData>("/kyb")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  async function upload(type: DocType, file: File) {
    setBusyType(type);
    setError("");
    try {
      const form = new FormData();
      form.set("type", type);
      form.set("file", file);
      await api("/kyb/documents", { method: "POST", form });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyType(null);
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await api(`/kyb/documents/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function submit() {
    setSubmitting(true);
    setError("");
    try {
      await api("/kyb/submit", { method: "POST" });
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;

  const locked = data.kybStatus === "submitted" || data.kybStatus === "approved";
  const types: DocType[] = [...data.required, ...(["tax_cert"] as DocType[]).filter((t) => !data.required.includes(t))];
  const missing = data.required.filter((t) => !data.documents.some((d) => d.type === t && d.status !== "rejected"));

  return (
    <>
      <PageHeader
        title="Verification"
        description="Verify once and ImaraPay covers you with every operator. Files are encrypted when stored."
        action={
          manager && !locked ? (
            <Button onClick={submit} loading={submitting} disabled={missing.length > 0}>
              Submit for review
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6">
        <Alert tone={banner[data.kybStatus].tone}>
          {banner[data.kybStatus].text}
          {me.merchant.kybNote && data.kybStatus === "rejected" ? (
            <span className="mt-1 block font-medium">Reviewer&apos;s note: {me.merchant.kybNote}</span>
          ) : null}
        </Alert>
        {error ? <Alert>{error}</Alert> : null}

        <Card>
          <CardHeader
            title="Documents"
            description={missing.length && !locked ? `${missing.length} required document${missing.length > 1 ? "s" : ""} still needed` : "PDF, JPG or PNG, up to 10 MB each"}
          />
          <ul className="divide-y divide-ink-100">
            {types.map((type) => {
              const docs = data.documents.filter((d) => d.type === type);
              const required = data.required.includes(type);
              return (
                <li key={type} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900">
                        {DOC_TYPES[type].label}
                        {!required ? <span className="ml-2 font-normal text-ink-400">Optional</span> : null}
                      </p>
                      <p className="text-sm text-ink-500">{DOC_TYPES[type].hint}</p>
                    </div>
                    {manager && !locked ? <UploadButton busy={busyType === type} onFile={(f) => upload(type, f)} hasFile={docs.length > 0} /> : null}
                  </div>

                  {docs.length ? (
                    <ul className="mt-3 grid gap-2">
                      {docs.map((doc) => (
                        <li key={doc.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5">
                          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-ink-400" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
                            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
                            <path d="M14 3v5h5" />
                          </svg>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-ink-900">{doc.fileName}</span>
                            <span className="block text-xs text-ink-500">
                              {formatBytes(doc.sizeBytes)} · uploaded {formatDate(doc.createdAt)}
                            </span>
                            {doc.reviewNote ? <span className="mt-1 block text-xs text-red-700">{doc.reviewNote}</span> : null}
                          </span>
                          <Badge tone={docTone[doc.status]}>{doc.status === "pending" ? (locked ? "In review" : "Uploaded") : doc.status === "approved" ? "Approved" : "Rejected"}</Badge>
                          {manager && !locked && doc.status !== "approved" ? (
                            <Button variant="ghost" size="sm" onClick={() => remove(doc.id)}>
                              Remove
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}

function UploadButton({ busy, hasFile, onFile }: { busy: boolean; hasFile: boolean; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}>
        {hasFile ? "Upload another" : "Upload"}
      </Button>
    </>
  );
}
