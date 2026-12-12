"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { STAFF_ROLES, can, useAdmin, type StaffRole, type StaffRow } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Button, Card, CardHeader, PageHeader, Spinner } from "@/components/ui";
import { initials } from "@/components/dashboard-shell";
import { ConfirmDialog } from "@/components/admin/confirm";
import { ButtonLink } from "@/components/admin/page-parts";

export default function StaffPage() {
  const { me } = useAdmin();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ row: StaffRow; action: "disable" | "enable" | "delete" } | null>(null);

  const load = useCallback(async () => setRows((await adminApi<{ data: StaffRow[] }>("/staff")).data), []);
  useEffect(() => {
    adminApi<{ data: StaffRow[] }>("/staff")
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  }, []);

  if (!can(me.role, "staff")) return <Alert tone="blue">Only super admins can manage staff.</Alert>;

  const text = {
    disable: { title: "Disable this staff account?", body: (s: StaffRow) => `${s.fullName} is signed out everywhere and can't sign in until you enable them again.`, label: "Disable" },
    enable: { title: "Enable this staff account?", body: (s: StaffRow) => `${s.fullName} can sign in again.`, label: "Enable" },
    delete: {
      title: "Delete this staff account?",
      body: (s: StaffRow) => `${s.fullName} (${s.email}) can no longer sign in. Their past actions stay in the audit log. To keep the account for later, disable it instead.`,
      label: "Delete",
    },
  };

  return (
    <>
      <PageHeader
        title="Staff"
        description="People at ImaraPay who can use this console. Give each person the narrowest role they need."
        action={<ButtonLink href="/admin/staff/new">Add staff</ButtonLink>}
      />
      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        <Card>
          {!rows ? (
            <Spinner />
          ) : (
            <ul className="divide-y divide-ink-100">
              {rows.map((s) => (
                <li key={s.id} className={`flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6 ${s.status === "suspended" ? "opacity-60" : ""}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy-900 text-xs font-semibold text-white">{initials(s.fullName)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-900">
                      {s.fullName}
                      {s.id === me.id ? <Badge>You</Badge> : null}
                      {s.status === "suspended" ? <Badge tone="red">Disabled</Badge> : null}
                    </span>
                    <span className="block truncate text-sm text-ink-500">
                      {s.email} · last sign-in {formatDate(s.lastLoginAt, true)}
                    </span>
                  </span>
                  <Badge tone={s.role === "super_admin" ? "amber" : "gray"}>{STAFF_ROLES[s.role].label}</Badge>
                  <span className="flex gap-1">
                    <ButtonLink href={`/admin/staff/${s.id}`} variant="ghost" size="sm">
                      Edit
                    </ButtonLink>
                    {s.id !== me.id ? (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => setPending({ row: s, action: s.status === "suspended" ? "enable" : "disable" })}>
                          {s.status === "suspended" ? "Enable" : "Disable"}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setPending({ row: s, action: "delete" })}>
                          Delete
                        </Button>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="What each role can do" />
          <dl className="grid gap-x-6 gap-y-4 px-5 py-5 text-sm sm:grid-cols-2 sm:px-6">
            {(Object.keys(STAFF_ROLES) as StaffRole[]).map((r) => (
              <div key={r}>
                <dt className="font-medium text-ink-900">{STAFF_ROLES[r].label}</dt>
                <dd className="text-ink-500">{STAFF_ROLES[r].hint}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      {pending ? (
        <ConfirmDialog
          open
          title={text[pending.action].title}
          confirmLabel={text[pending.action].label}
          danger={pending.action !== "enable"}
          onClose={() => setPending(null)}
          onConfirm={async () => {
            const { row, action } = pending;
            if (action === "delete") await adminApi(`/staff/${row.id}`, { method: "DELETE" });
            else await adminApi(`/staff/${row.id}/${action}`, { method: "POST" });
            setPending(null);
            await load();
          }}
        >
          {text[pending.action].body(pending.row)}
        </ConfirmDialog>
      ) : null}
    </>
  );
}
