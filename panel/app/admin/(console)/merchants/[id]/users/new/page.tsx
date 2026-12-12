"use client";

import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";
import { ROLES } from "@/lib/format";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Input, Spinner } from "@/components/ui";
import { FormPage, FormSection } from "@/components/admin/page-parts";

const ROLE_CHOICES = ["admin", "developer", "viewer"] as const;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Add a person to a merchant. */
export default function NewMerchantUserPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error } = useMerchant(id);

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const back = `/admin/merchants/${id}?tab=users`;

  return (
    <FormPage
      back={{ href: back, label: merchantName(data.merchant) }}
      title="Add a user"
      description={`Give someone their own sign-in to ${merchantName(data.merchant)}'s dashboard.`}
      submitLabel="Add user"
      onSubmit={async (f) => {
        await adminApi(`/merchants/${id}/users`, {
          method: "POST",
          body: { fullName: text(f, "fullName"), email: text(f, "email"), role: f.get("role"), temporaryPassword: text(f, "temporaryPassword") },
        });
        router.push(back);
      }}
    >
      <FormSection title="Person">
        <Field label="Full name">{(fid) => <Input id={fid} name="fullName" required minLength={2} autoComplete="off" />}</Field>
        <Field label="Email" hint="One email can belong to one merchant only.">
          {(fid) => <Input id={fid} name="email" type="email" required autoComplete="off" />}
        </Field>
      </FormSection>

      <FormSection title="Role" description="What they can do. A merchant's owner is set when the business is created.">
        <div className="grid gap-2">
          {ROLE_CHOICES.map((r) => (
            <label key={r} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 px-4 py-3 has-[:checked]:border-navy-600 has-[:checked]:bg-navy-50/50 has-[:checked]:ring-1 has-[:checked]:ring-navy-600">
              <input type="radio" name="role" value={r} defaultChecked={r === "developer"} className="mt-0.5 accent-navy-700" />
              <span>
                <span className="block text-sm font-semibold text-ink-900">{ROLES[r].label}</span>
                <span className="block text-sm text-ink-500">{ROLES[r].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </FormSection>

      <FormSection title="Access" description="How they get in.">
        <Field label="Temporary password" hint="Optional. Leave empty to email them an invite link instead (recommended). At least 10 characters.">
          {(fid) => <Input id={fid} name="temporaryPassword" minLength={10} autoComplete="new-password" />}
        </Field>
      </FormSection>
    </FormPage>
  );
}
