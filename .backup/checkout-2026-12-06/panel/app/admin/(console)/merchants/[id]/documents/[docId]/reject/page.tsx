"use client";

import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";
import { DOC_TYPES, formatBytes, formatDate } from "@/lib/format";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Spinner } from "@/components/ui";
import { DetailList, FormPage, FormSection, TextArea } from "@/components/admin/page-parts";

/** Reject one verification document, telling the business what's wrong. */
export default function RejectDocumentPage() {
  const { id, docId } = useParams<{ id: string; docId: string }>();
  const router = useRouter();
  const { data, error } = useMerchant(id);

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const doc = data.documents.find((d) => d.id === docId);
  const back = `/admin/merchants/${id}?tab=verification`;
  if (!doc) return <Alert>Document not found.</Alert>;

  return (
    <FormPage
      back={{ href: back, label: merchantName(data.merchant) }}
      title="Reject document"
      description="The business sees your note next to the file and can upload a new copy."
      submitLabel="Reject document"
      danger
      onSubmit={async (f) => {
        await adminApi(`/documents/${docId}/review`, { method: "POST", body: { status: "rejected", note: String(f.get("note") ?? "").trim() } });
        router.push(back);
      }}
    >
      <FormSection title="Document">
        <div className="rounded-xl border border-ink-100">
          <DetailList
            rows={[
              ["Type", DOC_TYPES[doc.type].label],
              ["File", doc.fileName],
              ["Size", formatBytes(doc.sizeBytes)],
              ["Uploaded", formatDate(doc.createdAt, true)],
            ]}
          />
        </div>
      </FormSection>
      <FormSection title="What's wrong" description="Be specific, so the business gets it right the next time.">
        <Field label="Note to the business">
          {(fid) => <TextArea id={fid} name="note" required minLength={3} placeholder="The photo is blurry. Upload a clear photo of both sides of the ID." />}
        </Field>
      </FormSection>
    </FormPage>
  );
}
