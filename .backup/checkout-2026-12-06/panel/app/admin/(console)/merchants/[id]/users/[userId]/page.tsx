"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { adminApi } from "@/lib/api";
import { ROLES } from "@/lib/format";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Input, Spinner } from "@/components/ui";
import { FormPage, FormSection } from "@/components/admin/page-parts";

const ROLE_CHOICES = ["owner", "admin", "developer", "viewer"] as const;

/** Edit a merchant user's name and role. Choosing "Owner" moves ownership. */
export default function EditMerchantUserPage() {
  const { id, userId } = useParams<{ id: string; userId: string }>();
  const router = useRouter();
  const fromUsers = useSearchParams().get("from") === "users";
  const { data, error } = useMerchant(id);

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const user = data.users.find((u) => u.id === userId);
  // Opened from the Merchant users list → go back there; otherwise back to the business's Users tab.
  const back = fromUsers ? "/admin/users" : `/admin/merchants/${id}?tab=users`;
  if (!user) return <Alert>User not found.</Alert>;

  const isOwner = user.role === "owner";
  const canBeOwner = user.status === "active" && !user.invitePending;
  const currentOwner = data.users.find((u) => u.role === "owner");

  return (
    <FormPage
      back={{ href: back, label: fromUsers ? "Merchant users" : merchantName(data.merchant) }}
      title={`Edit ${user.fullName}`}
      description={user.email}
      submitLabel="Save changes"
      onSubmit={async (f) => {
        const role = String(f.get("role") ?? user.role);
        await adminApi(`/merchants/${id}/users/${userId}`, {
          method: "PATCH",
          body: { fullName: String(f.get("fullName") ?? "").trim(), ...(role !== user.role ? { role } : {}) },
        });
        router.push(back);
      }}
    >
      <FormSection title="Person">
        <Field label="Full name">{(fid) => <Input id={fid} name="fullName" defaultValue={user.fullName} required minLength={2} />}</Field>
        <Field label="Email" hint="Email can't be changed. Add a new user instead.">
          {(fid) => <Input id={fid} value={user.email} disabled readOnly />}
        </Field>
      </FormSection>

      <FormSection
        title="Role"
        description={isOwner ? "This person is the owner. To change that, make someone else the owner." : "Choosing Owner moves ownership to this person; the current owner becomes an admin."}
      >
        {isOwner ? (
          <Alert tone="blue">Owner: {ROLES.owner.hint}.</Alert>
        ) : (
          <div className="grid gap-2">
            {ROLE_CHOICES.map((r) => {
              const disabled = r === "owner" && !canBeOwner;
              return (
                <label
                  key={r}
                  className={`flex items-start gap-3 rounded-xl border border-ink-200 px-4 py-3 has-[:checked]:border-navy-600 has-[:checked]:bg-navy-50/50 has-[:checked]:ring-1 has-[:checked]:ring-navy-600 ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                >
                  <input type="radio" name="role" value={r} defaultChecked={r === user.role} disabled={disabled} className="mt-0.5 accent-navy-700" />
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">{ROLES[r].label}</span>
                    <span className="block text-sm text-ink-500">
                      {r === "owner"
                        ? canBeOwner
                          ? `Moves ownership from ${currentOwner?.fullName ?? "the current owner"}.`
                          : "Only someone who has signed in can become the owner."
                        : ROLES[r].hint}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </FormSection>
    </FormPage>
  );
}
