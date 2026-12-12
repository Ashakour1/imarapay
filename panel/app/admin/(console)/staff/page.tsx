"use client";

import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { STAFF_ROLES, can, useAdmin, type StaffRole, type StaffRow } from "@/lib/admin";
import { formatDate, timeAgo } from "@/lib/format";
import { Alert, Card, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { initials } from "@/components/dashboard-shell";
import { ConfirmDialog } from "@/components/admin/confirm";
import { ButtonLink } from "@/components/admin/page-parts";
import { ROLE_LOOK, RoleIcon } from "@/components/admin/staff-roles";

type Action = "disable" | "enable" | "delete";

const TEXT: Record<Action, { title: string; label: string; body: (s: StaffRow) => string }> = {
  disable: { title: "Disable this staff account?", label: "Disable", body: (s) => `${s.fullName} is signed out everywhere and can't sign in until you enable them again.` },
  enable: { title: "Enable this staff account?", label: "Enable", body: (s) => `${s.fullName} can sign in again.` },
  delete: {
    title: "Delete this staff account?",
    label: "Delete",
    body: (s) => `${s.fullName} (${s.email}) can no longer sign in. Their past actions stay in the audit log. To keep the account for later, disable it instead.`,
  },
};

const Icon = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const StaffPage = () => {
  const { me } = useAdmin();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState("");
  const [role, setRole] = useState<StaffRole | null>(null);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [pending, setPending] = useState<{ row: StaffRow; action: Action } | null>(null);

  const load = () =>
    adminApi<{ data: StaffRow[] }>("/staff")
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  if (!can(me.role, "staff")) return <Alert tone="blue">Only super admins can manage staff.</Alert>;

  const q = query.trim().toLowerCase();
  const shown = (rows ?? []).filter((s) => (!role || s.role === role) && (!q || `${s.fullName} ${s.email}`.toLowerCase().includes(q)));
  const active = rows?.filter((s) => s.status === "active").length ?? 0;

  return (
    <>
      <PageHeader
        title="Staff"
        description="People at ImaraPay who can use this console. Give each person the narrowest role they need."
        action={
          <ButtonLink href="/admin/staff/new">
            <Icon d="M12 5v14M5 12h14" />
            Add staff
          </ButtonLink>
        }
      />

      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}

        {/* Roles: what each can do, how many people have it. Click to filter. */}
        <section aria-label="Roles" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(STAFF_ROLES) as StaffRole[]).map((r) => {
            const n = rows?.filter((s) => s.role === r).length ?? 0;
            const selected = role === r;
            return (
              <button
                key={r}
                type="button"
                aria-pressed={selected}
                onClick={() => setRole(selected ? null : r)}
                className={`flex flex-col rounded-2xl border bg-white p-5 text-left transition-colors ${selected ? "border-navy-700 ring-1 ring-navy-700" : "border-ink-100 hover:border-ink-200"}`}
              >
                <span className="flex items-center justify-between">
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${ROLE_LOOK[r].chip}`}>
                    <RoleIcon role={r} />
                  </span>
                  <span className="text-2xl font-semibold text-ink-900 tabular-nums">{rows ? n : "–"}</span>
                </span>
                <span className="mt-4 text-sm font-semibold text-ink-900">{STAFF_ROLES[r].label}</span>
                <span className="mt-0.5 text-sm text-ink-500">{STAFF_ROLES[r].hint}</span>
              </button>
            );
          })}
        </section>

        <Card>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold text-ink-900">Team members</h2>
              <p className="mt-0.5 text-sm text-ink-500">{rows ? `${rows.length} people · ${active} active` : " "}</p>
            </div>
            {role ? (
              <button type="button" onClick={() => setRole(null)} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ROLE_LOOK[role].pill}`}>
                {STAFF_ROLES[role].label}
                <Icon d="M6 6l12 12M18 6 6 18" className="h-3 w-3" />
              </button>
            ) : null}
            <label className="relative w-full sm:w-64">
              <span className="sr-only">Search staff</span>
              <Icon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4 4" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or email"
                className="h-9 w-full rounded-lg border border-ink-200 bg-white pr-3 pl-9 text-sm text-ink-900 placeholder:text-ink-400 focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
              />
            </label>
          </div>

          {!rows ? (
            <Spinner />
          ) : !shown.length ? (
            <EmptyState title="No one matches" body="Try another name, or clear the role filter." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-ink-50/60 text-left text-xs text-ink-500">
                  <tr className="border-b border-ink-100">
                    <th className="px-5 py-2.5 font-medium sm:px-6">Member</th>
                    <th className="px-3 py-2.5 font-medium">Role</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Last sign-in</th>
                    <th className="px-3 py-2.5 font-medium">Added</th>
                    <th className="px-5 py-2.5 sm:px-6">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {shown.map((s) => {
                    const off = s.status === "suspended";
                    const you = s.id === me.id;
                    return (
                      <tr key={s.id} className="hover:bg-ink-50/50">
                        <td className="px-5 py-3.5 sm:px-6">
                          <span className={`flex items-center gap-3 ${off ? "opacity-60" : ""}`}>
                            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold ${ROLE_LOOK[s.role].avatar}`}>{initials(s.fullName)}</span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2 font-medium text-ink-900">
                                {s.fullName}
                                {you ? <span className="rounded-full bg-ink-100 px-1.5 py-px text-[11px] font-medium text-ink-600">You</span> : null}
                              </span>
                              <span className="block truncate text-ink-500">{s.email}</span>
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${ROLE_LOOK[s.role].pill}`}>{STAFF_ROLES[s.role].label}</span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className={`inline-flex items-center gap-1.5 text-sm ${off ? "text-red-700" : "text-ink-700"}`}>
                            <span className={`h-2 w-2 rounded-full ${off ? "bg-red-500" : "bg-brand-500"}`} />
                            {off ? "Disabled" : "Active"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-ink-700" title={formatDate(s.lastLoginAt, true)}>
                          {s.lastLoginAt ? timeAgo(s.lastLoginAt) : <span className="text-ink-400">Never</span>}
                        </td>
                        <td className="px-3 py-3.5 text-ink-500">{formatDate(s.createdAt)}</td>
                        <td className="px-5 py-3.5 sm:px-6">
                          <span className="relative flex items-center justify-end gap-1">
                            <ButtonLink href={`/admin/staff/${s.id}`} variant="secondary" size="sm">
                              Edit
                            </ButtonLink>
                            {!you ? (
                              <button
                                type="button"
                                aria-label={`More for ${s.fullName}`}
                                aria-expanded={menu === s.id}
                                onClick={() => setMenu(menu === s.id ? null : s.id)}
                                className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                              >
                                <Icon d="M12 6h.01M12 12h.01M12 18h.01" className="h-5 w-5" />
                              </button>
                            ) : (
                              <span className="w-8" />
                            )}
                            {menu === s.id ? (
                              <>
                                <span className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                                <span className="absolute top-full right-0 z-20 mt-1 grid w-44 rounded-xl border border-ink-100 bg-white p-1 shadow-lg">
                                  <MenuItem
                                    onClick={() => {
                                      setMenu(null);
                                      setPending({ row: s, action: off ? "enable" : "disable" });
                                    }}
                                  >
                                    {off ? "Enable account" : "Disable account"}
                                  </MenuItem>
                                  <MenuItem
                                    danger
                                    onClick={() => {
                                      setMenu(null);
                                      setPending({ row: s, action: "delete" });
                                    }}
                                  >
                                    Delete account
                                  </MenuItem>
                                </span>
                              </>
                            ) : null}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {pending ? (
        <ConfirmDialog
          open
          title={TEXT[pending.action].title}
          confirmLabel={TEXT[pending.action].label}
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
          {TEXT[pending.action].body(pending.row)}
        </ConfirmDialog>
      ) : null}
    </>
  );
};

export default StaffPage;

const MenuItem = ({ danger = false, onClick, children }: { danger?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${danger ? "text-red-700 hover:bg-red-50" : "text-ink-700 hover:bg-ink-50"}`}>
    {children}
  </button>
);
