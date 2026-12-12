"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { DOC_TYPES } from "@/lib/format";
import { merchantName, missingApprovals, useMerchant } from "@/lib/merchant";
import { Alert, Field, Spinner } from "@/components/ui";
import { ChoiceCards, FormPage, FormSection, TextArea } from "@/components/admin/page-parts";

/** Approve or reject a business's verification, with a note. */
export default function DecisionPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { refreshStats } = useAdmin();
  const { data, error } = useMerchant(id);
  const [decision, setDecision] = useState<"approve" | "reject">(params.get("d") === "reject" ? "reject" : "approve");

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const m = data.merchant;
  const back = `/admin/merchants/${id}`;
  const missing = missingApprovals(data);
  const approve = decision === "approve";

  if (m.kybStatus !== "submitted") {
    return <Alert tone="blue">This business has no verification waiting for a decision.</Alert>;
  }

  return (
    <FormPage
      back={{ href: back, label: merchantName(m) }}
      title="Verification decision"
      description={`Decide whether ${m.legalName} is verified. The owner is emailed the result.`}
      submitLabel={approve ? "Approve business" : "Reject verification"}
      danger={!approve}
      onSubmit={async (f) => {
        const note = String(f.get("note") ?? "").trim();
        await adminApi(`/merchants/${id}/decision`, { method: "POST", body: { decision, note: note || undefined } });
        await refreshStats();
        router.push(back);
      }}
    >
      <FormSection title="Decision">
        <ChoiceCards
          name="decision"
          value={decision}
          onChange={setDecision}
          options={[
            { value: "approve", label: "Approve", hint: "The business becomes active and can take live payments.", disabled: missing.length > 0 },
            { value: "reject", label: "Reject", hint: "The business uploads new documents and submits again." },
          ]}
        />
        {missing.length ? (
          <Alert tone="amber">To approve, first approve: {missing.map((t) => DOC_TYPES[t].label.toLowerCase()).join(", ")}.</Alert>
        ) : null}
      </FormSection>

      <FormSection title={approve ? "Note" : "What needs fixing"} description={approve ? "Optional. Kept on the record." : "The business sees this note, so be specific."}>
        <Field label={approve ? "Note (optional)" : "Note to the business"}>
          {(fid) => (
            <TextArea
              id={fid}
              name="note"
              key={decision}
              required={!approve}
              minLength={approve ? undefined : 3}
              placeholder={approve ? "Checked against the registry." : "The ID photo is blurry. Upload a clear photo of both sides."}
            />
          )}
        </Field>
      </FormSection>
    </FormPage>
  );
}
