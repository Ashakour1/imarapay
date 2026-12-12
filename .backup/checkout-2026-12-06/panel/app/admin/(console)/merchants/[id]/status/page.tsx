"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Spinner } from "@/components/ui";
import { FormPage, FormSection, TextArea } from "@/components/admin/page-parts";

/** Suspend a business, or bring a suspended one back. Needs a reason. */
export default function StatusPage() {
  const { id } = useParams<{ id: string }>();
  const to = useSearchParams().get("to") === "active" ? "active" : "suspended";
  const router = useRouter();
  const { refreshStats } = useAdmin();
  const { data, error } = useMerchant(id);

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const m = data.merchant;
  const back = `/admin/merchants/${id}`;
  const suspend = to === "suspended";

  return (
    <FormPage
      back={{ href: back, label: merchantName(m) }}
      title={suspend ? `Suspend ${merchantName(m)}` : `Reactivate ${merchantName(m)}`}
      description={
        suspend
          ? "Use this when something looks wrong. The business can still sign in, but can't take live payments."
          : m.kybStatus === "approved"
            ? "The business becomes active again and can create live API keys."
            : "The business isn't verified, so it goes back to pending until it is."
      }
      submitLabel={suspend ? "Suspend business" : "Reactivate business"}
      danger={suspend}
      onSubmit={async (f) => {
        await adminApi(`/merchants/${id}/status`, { method: "POST", body: { status: to, reason: String(f.get("reason") ?? "").trim() } });
        await refreshStats();
        router.push(back);
      }}
    >
      {suspend ? (
        <FormSection title="What happens">
          <ul className="grid gap-2 text-sm text-ink-700">
            <li>• Its live API keys are revoked straight away.</li>
            <li>• New live payments are refused.</li>
            <li>• Test mode keeps working, and you can reactivate it later.</li>
          </ul>
        </FormSection>
      ) : null}
      <FormSection title="Reason" description="Kept in the activity log so the team knows why.">
        <Field label="Reason">
          {(fid) => <TextArea id={fid} name="reason" required minLength={3} placeholder={suspend ? "Unusual chargeback rate this week." : "Issue resolved with the owner."} />}
        </Field>
      </FormSection>
    </FormPage>
  );
}
