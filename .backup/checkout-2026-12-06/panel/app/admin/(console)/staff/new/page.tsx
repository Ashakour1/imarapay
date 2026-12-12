"use client";

import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { Alert, Field, Input } from "@/components/ui";
import { FormPage, FormSection } from "@/components/admin/page-parts";
import { StaffRoleChoice } from "@/components/admin/staff-roles";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export default function NewStaffPage() {
  const router = useRouter();
  const { me } = useAdmin();
  if (!can(me.role, "staff")) return <Alert tone="blue">Only super admins can manage staff.</Alert>;

  return (
    <FormPage
      back={{ href: "/admin/staff", label: "Staff" }}
      title="Add a staff member"
      description="They sign in at /admin/login with the temporary password, and should change it with “Forgot password”."
      submitLabel="Add staff member"
      onSubmit={async (f) => {
        await adminApi("/staff", {
          method: "POST",
          body: { fullName: text(f, "fullName"), email: text(f, "email"), role: f.get("role"), temporaryPassword: String(f.get("temporaryPassword") ?? "") },
        });
        router.push("/admin/staff");
      }}
    >
      <FormSection title="Person">
        <Field label="Full name">{(id) => <Input id={id} name="fullName" required minLength={2} autoComplete="off" />}</Field>
        <Field label="Work email">{(id) => <Input id={id} name="email" type="email" required autoComplete="off" placeholder="name@imarapay.africa" />}</Field>
      </FormSection>
      <FormSection title="Role" description="Give the narrowest role that lets them do their job.">
        <StaffRoleChoice defaultValue="support" />
      </FormSection>
      <FormSection title="Temporary password" description="Share it privately, never by email or chat.">
        <Field label="Temporary password" hint="At least 12 characters.">
          {(id) => <Input id={id} name="temporaryPassword" required minLength={12} autoComplete="new-password" />}
        </Field>
      </FormSection>
    </FormPage>
  );
}
