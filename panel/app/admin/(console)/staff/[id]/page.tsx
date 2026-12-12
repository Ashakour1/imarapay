"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin, type StaffRow } from "@/lib/admin";
import { Alert, Field, Input, Spinner } from "@/components/ui";
import { FormPage, FormSection } from "@/components/admin/page-parts";
import { StaffRoleChoice } from "@/components/admin/staff-roles";

export default function EditStaffPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const [staff, setStaff] = useState<StaffRow | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi<StaffRow>(`/staff/${id}`)
      .then(setStaff)
      .catch((e) => setError(e.message));
  }, [id]);

  if (!can(me.role, "staff")) return <Alert tone="blue">Only super admins can manage staff.</Alert>;
  if (!staff) return error ? <Alert>{error}</Alert> : <Spinner />;
  const self = staff.id === me.id;

  return (
    <FormPage
      back={{ href: "/admin/staff", label: "Staff" }}
      title={`Edit ${staff.fullName}`}
      description={staff.email}
      submitLabel="Save changes"
      onSubmit={async (f) => {
        const fullName = String(f.get("fullName") ?? "").trim();
        await adminApi(`/staff/${id}`, { method: "PATCH", body: self ? { fullName } : { fullName, role: f.get("role") } });
        router.push("/admin/staff");
      }}
    >
      <FormSection title="Person">
        <Field label="Full name">{(fid) => <Input id={fid} name="fullName" defaultValue={staff.fullName} required minLength={2} />}</Field>
        <Field label="Email" hint="Email can't be changed. Create a new account instead.">
          {(fid) => <Input id={fid} value={staff.email} disabled readOnly />}
        </Field>
      </FormSection>
      <FormSection title="Role" description={self ? "You can't change your own role. Ask another super admin." : "Takes effect the next time they load a page."}>
        <StaffRoleChoice defaultValue={staff.role} disabled={self} />
      </FormSection>
    </FormPage>
  );
}
