"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { adminApi } from "@/lib/api";
import { MERCHANT_STATUS, can, useAdmin } from "@/lib/admin";
import { ROLES, formatDate, timeAgo } from "@/lib/format";
import type { Role } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, Input, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/admin/confirm";
import { MiniStat as Stat } from "@/components/admin/page-parts";
import { initials } from "@/components/dashboard-shell";

type UserRow = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  lastLoginAt: string | null;
  status: "active" | "suspended";
  createdAt: string;
  invitePending: boolean;
  merchantId: string;
  merchantName: string;
  merchantStatus: keyof typeof MERCHANT_STATUS;
};
type Totals = { total: number; active: number; invited: number; disabled: number; active7d: number };
type Status = "" | "active" | "invited" | "disabled";
type Action = "disable" | "enable" | "send-access" | "sign-out" | "delete";
type Pending = { user: UserRow; action: Action };

const tabs: { key: Status; label: string; count: keyof Totals }[] = [
  { key: "", label: "All", count: "total" },
  { key: "active", label: "Active", count: "active" },
  { key: "invited", label: "Invited", count: "invited" },
  { key: "disabled", label: "Disabled", count: "disabled" },
];

const ACTION_TEXT: Record<Action, { title: string; body: (u: UserRow) => string; label: string; danger?: boolean; done: (u: UserRow) => string }> = {
  disable: {
    title: "Disable this user?",
    body: (u) => `${u.fullName} is signed out everywhere and can't sign in to ${u.merchantName} until you enable them again.`,
    label: "Disable",
    danger: true,
    done: (u) => `${u.fullName} was disabled.`,
  },
  enable: { title: "Enable this user?", body: (u) => `${u.fullName} can sign in to ${u.merchantName} again.`, label: "Enable", done: (u) => `${u.fullName} was enabled.` },
  "send-access": {
    title: "Send a sign-in link?",
    body: (u) => (u.invitePending ? `We'll email a new invitation to ${u.email}.` : `We'll email ${u.email} a link to reset their password.`),
    label: "Send email",
    done: (u) => `Email sent to ${u.email}.`,
  },
  "sign-out": {
    title: "Sign out everywhere?",
    body: (u) => `Every session ${u.fullName} has open is ended. They can sign in again right away.`,
    label: "Sign out",
    done: (u) => `${u.fullName} was signed out of every device.`,
  },
  delete: {
    title: "Delete this user?",
    body: (u) => `${u.fullName} (${u.email}) loses access to ${u.merchantName} straight away. Their past actions stay in the audit log. To keep the account for later, disable it instead.`,
    label: "Delete user",
    danger: true,
    done: (u) => `${u.fullName} was deleted.`,
  },
};

const AVATAR_TONES = ["bg-navy-100 text-navy-800", "bg-brand-50 text-brand-700", "bg-amber-50 text-amber-800", "bg-blue-50 text-blue-700", "bg-ink-100 text-ink-700"];
function avatarTone(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

function StatusPill({ u }: { u: UserRow }) {
  const [label, dot, text] =
    u.status === "suspended" ? ["Disabled", "bg-red-500", "text-red-700"] : u.invitePending ? ["Invited", "bg-amber-500", "text-amber-800"] : ["Active", "bg-brand-500", "text-ink-800"];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

type MenuItem = { label: string; onSelect: () => void; danger?: boolean } | { label: string; href: string } | "divider";

/** "⋯" button with a small menu. Uses fixed positioning so the table's horizontal scroll doesn't clip it. */
function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btn.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  function toggle() {
    if (pos) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    const height = items.reduce((h, it) => h + (it === "divider" ? 9 : 36), 12);
    const below = r.bottom + 6 + height < window.innerHeight;
    setPos({ top: below ? r.bottom + 6 : r.top - 6 - height, right: window.innerWidth - r.right });
  }

  const itemClass = "flex w-full items-center rounded-lg px-3 py-2 text-left text-[13px] font-medium focus:outline-none";
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={toggle}
        className={`grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 ${pos ? "bg-ink-100 text-ink-900" : ""}`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {pos ? (
        <div
          ref={menu}
          role="menu"
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-40 w-52 rounded-xl border border-ink-100 bg-white p-1.5 shadow-lg shadow-ink-950/10"
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const els = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
            const i = els.indexOf(document.activeElement as HTMLElement);
            els[(i + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length]?.focus();
          }}
        >
          {items.map((it, i) =>
            it === "divider" ? (
              <div key={`d${i}`} role="separator" className="my-1 h-px bg-ink-100" />
            ) : "href" in it ? (
              <Link key={it.label} role="menuitem" href={it.href} className={`${itemClass} text-ink-800 hover:bg-ink-50 focus:bg-ink-50`}>
                {it.label}
              </Link>
            ) : (
              <button
                key={it.label}
                role="menuitem"
                type="button"
                onClick={() => {
                  setPos(null);
                  it.onSelect();
                }}
                className={`${itemClass} ${it.danger ? "text-red-700 hover:bg-red-50 focus:bg-red-50" : "text-ink-800 hover:bg-ink-50 focus:bg-ink-50"}`}
              >
                {it.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </>
  );
}

function SkeletonRows() {
  return (
    <div className="divide-y divide-ink-100" aria-label="Loading users">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-2.5">
          <span className="h-8 w-8 rounded-full bg-ink-100" />
          <span className="grid flex-1 gap-1.5">
            <span className="h-3 w-40 rounded bg-ink-100" />
            <span className="h-2.5 w-56 rounded bg-ink-100/70" />
          </span>
          <span className="hidden h-3 w-28 rounded bg-ink-100 md:block" />
          <span className="hidden h-5 w-16 rounded-full bg-ink-100 sm:block" />
        </div>
      ))}
    </div>
  );
}

export default function UsersPage() {
  const { me } = useAdmin();
  const [status, setStatus] = useState<Status>("");
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);

  const path = useCallback(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (role) p.set("role", role);
    if (q.trim()) p.set("q", q.trim());
    return `/users?${p}`;
  }, [status, role, q]);

  const load = useCallback(async () => {
    const r = await adminApi<{ data: UserRow[]; totals: Totals }>(path());
    setRows(r.data);
    setTotals(r.totals);
  }, [path]);

  useEffect(() => {
    const t = setTimeout(() => {
      adminApi<{ data: UserRow[]; totals: Totals }>(path())
        .then((r) => {
          setRows(r.data);
          setTotals(r.totals);
          setError("");
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [path]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const compliance = can(me.role, "compliance");
  const support = compliance || me.role === "support";
  const filtered = !!(status || role || q.trim());

  const editHref = (u: UserRow) => `/admin/merchants/${u.merchantId}/users/${u.id}?from=users`;

  function menuFor(u: UserRow): MenuItem[] {
    const edit: MenuItem[] = compliance ? [{ label: "Edit user", href: editHref(u) }] : [];
    const access: MenuItem[] = [];
    if (support && u.status !== "suspended") {
      access.push({ label: u.invitePending ? "Resend invite" : "Send password reset", onSelect: () => setPending({ user: u, action: "send-access" }) });
      if (!u.invitePending) access.push({ label: "Sign out everywhere", onSelect: () => setPending({ user: u, action: "sign-out" }) });
    }
    const view: MenuItem[] = [];
    view.push({ label: "Open business", href: `/admin/merchants/${u.merchantId}?tab=users` });
    view.push({
      label: "Copy email",
      onSelect: () =>
        navigator.clipboard
          .writeText(u.email)
          .then(() => setNotice(`Copied ${u.email}.`))
          .catch(() => setError("Couldn't copy to the clipboard.")),
    });
    const danger: MenuItem[] = [];
    if (compliance && u.role !== "owner") {
      danger.push(
        u.status === "suspended"
          ? { label: "Enable user", onSelect: () => setPending({ user: u, action: "enable" }) }
          : { label: "Disable user", danger: true, onSelect: () => setPending({ user: u, action: "disable" }) },
        { label: "Delete user", danger: true, onSelect: () => setPending({ user: u, action: "delete" }) },
      );
    }
    return [edit, access, view, danger].filter((g) => g.length).flatMap((g, i) => (i ? ["divider" as const, ...g] : g));
  }

  const pct = (n: number) => (totals && totals.total ? `${Math.round((n / totals.total) * 100)}% of all users` : undefined);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-xl font-semibold tracking-tight text-ink-900">Merchant users</h1>
        <p className="text-sm text-ink-500">Everyone who can sign in to a merchant dashboard, across every merchant.</p>
      </div>
      <div className="grid gap-3">
        {error ? <Alert>{error}</Alert> : null}
        {notice ? (
          <Alert tone="green">
            <span className="flex items-center justify-between gap-3">
              {notice}
              <button type="button" aria-label="Dismiss" onClick={() => setNotice("")} className="text-brand-700 hover:text-brand-900">
                ✕
              </button>
            </span>
          </Alert>
        ) : null}

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Total users" value={totals?.total } hint={totals ? `${totals.active} active` : undefined} />
          <Stat label="Signed in this week" value={totals?.active7d } hint={totals ? pct(totals.active7d) : undefined} />
          <Stat label="Waiting on invite" value={totals?.invited } hint={totals ? "Haven't set a password yet" : undefined} />
          <Stat label="Disabled" value={totals?.disabled } hint={totals ? "Can't sign in" : undefined} />
        </div>

        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-3 py-2">
            <div className="flex flex-wrap gap-1 rounded-xl bg-ink-50 p-1 ring-1 ring-ink-100">
              {tabs.map((t) => (
                <button
                  key={t.key || "all"}
                  type="button"
                  onClick={() => setStatus(t.key)}
                  aria-pressed={status === t.key}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${status === t.key ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-600 hover:text-ink-900"}`}
                >
                  {t.label}
                  {totals ? (
                    <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${status === t.key ? "bg-navy-100 text-navy-800" : "bg-ink-100 text-ink-600"}`}>{totals[t.count]}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <div className="flex flex-1 flex-wrap justify-end gap-2">
              <div className="relative w-full sm:w-72">
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <Input aria-label="Search users" placeholder="Search name, email or business" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 pl-9" />
              </div>
              <div className="w-full sm:w-40">
                <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="h-9">
                  <option value="">All roles</option>
                  {(Object.keys(ROLES) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLES[r].label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {!rows ? (
            <SkeletonRows />
          ) : rows.length === 0 ? (
            <EmptyState
              title={filtered ? "No users match" : "No merchant users yet"}
              body={filtered ? "Try a different search, role or status." : "People appear here once a business signs up or invites someone."}
              action={
                filtered ? (
                  <button
                    type="button"
                    className="text-sm font-medium text-navy-700 hover:underline"
                    onClick={() => {
                      setStatus("");
                      setRole("");
                      setQ("");
                    }}
                  >
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">User</th>
                    <th className="px-3 py-2 font-medium">Business</th>
                    <th className="px-3 py-2 font-medium">Role</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Last sign-in</th>
                    <th className="px-4 py-2 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {rows.map((u) => {
                    const off = u.status === "suspended";
                    const ms = MERCHANT_STATUS[u.merchantStatus];
                    return (
                      <tr key={u.id} className="transition-colors hover:bg-ink-50/70">
                        <td className="px-4 py-2">
                          <div className={`flex items-center gap-3 ${off ? "opacity-60" : ""}`}>
                            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${avatarTone(u.email)}`}>{initials(u.fullName)}</span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2">
                                <span className="truncate font-medium text-ink-900">{u.fullName}</span>
                              </span>
                              <span className="block max-w-64 truncate text-xs text-ink-500">{u.email}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Link href={`/admin/merchants/${u.merchantId}`} className="group flex max-w-52 items-center gap-2.5">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-ink-100 text-[10px] font-semibold text-ink-700">{initials(u.merchantName)}</span>
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-ink-900 group-hover:text-navy-700 group-hover:underline">{u.merchantName}</span>
                              {ms && u.merchantStatus !== "active" ? <span className={`block text-xs ${ms.tone === "red" ? "text-red-700" : "text-ink-500"}`}>{ms.text}</span> : null}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={u.role === "owner" ? "green" : "gray"}>{ROLES[u.role].label}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <StatusPill u={u} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-ink-600 tabular-nums">
                          {u.invitePending ? (
                            <span className="text-ink-400">Invited {timeAgo(u.createdAt)}</span>
                          ) : (
                            <span title={u.lastLoginAt ? formatDate(u.lastLoginAt, true) : undefined}>{timeAgo(u.lastLoginAt)}</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex justify-end">
                            <RowMenu label={`Actions for ${u.fullName}`} items={menuFor(u)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {rows && rows.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 px-4 py-2 text-xs text-ink-500">
              <span>
                Showing <span className="font-medium text-ink-700 tabular-nums">{rows.length}</span> {rows.length === 1 ? "user" : "users"}
                {filtered && totals ? <> of {totals.total}</> : null}
              </span>
              <span>Owners can&apos;t be disabled here. Move ownership on the business page first, or suspend the business.</span>
            </div>
          ) : null}
        </Card>
      </div>

      {pending ? (
        <ConfirmDialog
          open
          title={ACTION_TEXT[pending.action].title}
          confirmLabel={ACTION_TEXT[pending.action].label}
          danger={ACTION_TEXT[pending.action].danger ?? false}
          onClose={() => setPending(null)}
          onConfirm={async () => {
            const { user, action } = pending;
            if (action === "delete") await adminApi(`/merchants/${user.merchantId}/users/${user.id}`, { method: "DELETE" });
            else await adminApi(`/users/${user.id}/${action}`, { method: "POST" });
            setNotice(ACTION_TEXT[pending.action].done(pending.user));
            setPending(null);
            await load();
          }}
        >
          {ACTION_TEXT[pending.action].body(pending.user)}
        </ConfirmDialog>
      ) : null}
    </>
  );
}
