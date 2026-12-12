"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { ROLES, canManage, timeAgo } from "@/lib/format";
import type { Role } from "@/lib/types";
import { initials } from "@/components/dashboard-shell";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Spinner } from "@/components/ui";

type Member = { id: string; fullName: string; email: string; role: Role; status: "active" | "suspended"; lastLoginAt: string | null; createdAt: string; invitePending: boolean };

const INVITE_ROLES: Exclude<Role, "owner">[] = ["admin", "developer", "viewer"];

export default function TeamPage() {
  const { me, refresh } = useSession();
  const manager = canManage(me.user.role);
  const [people, setPeople] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);

  const load = useCallback(async () => setPeople((await api<{ data: Member[] }>("/team")).data), []);
  useEffect(() => {
    api<{ data: Member[] }>("/team")
      .then((r) => setPeople(r.data))
      .catch((e) => setError(e.message));
  }, []);

  async function act(fn: () => Promise<unknown>, message: string) {
    setError("");
    setNotice("");
    try {
      await fn();
      await Promise.all([load(), refresh()]);
      setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Team"
        description="Everyone who can sign in to this business's dashboard, and what they can do."
        action={manager ? <Button onClick={() => setInviting(true)}>Invite someone</Button> : null}
      />

      <div className="grid gap-6">
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="green">{notice}</Alert> : null}

        <Card>
          <CardHeader title={people ? `${people.length} ${people.length === 1 ? "person" : "people"}` : "People"} />
          {!people ? (
            <Spinner />
          ) : (
            <ul className="divide-y divide-ink-100">
              {people.map((p) => {
                const you = p.id === me.user.id;
                const editable = manager && !you && p.role !== "owner";
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${p.status === "suspended" ? "bg-ink-100 text-ink-400" : "bg-navy-100 text-navy-800"}`}>{initials(p.fullName)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink-900">{p.fullName}</span>
                        {you ? <Badge tone="blue">You</Badge> : null}
                        {p.invitePending ? <Badge tone="amber">Invited</Badge> : null}
                        {p.status === "suspended" ? <Badge tone="red">Access off</Badge> : null}
                      </span>
                      <span className="block truncate text-sm text-ink-500">
                        {p.email} · {p.invitePending ? `invited ${timeAgo(p.createdAt)}` : p.lastLoginAt ? `last signed in ${timeAgo(p.lastLoginAt)}` : "hasn't signed in yet"}
                      </span>
                    </span>

                    {editable ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <div className="w-36">
                          <Select aria-label={`Role for ${p.fullName}`} value={p.role} onChange={(e) => act(() => api(`/team/${p.id}`, { method: "PATCH", body: { role: e.target.value } }), `${p.fullName} is now ${ROLES[e.target.value as Role].label.toLowerCase()}.`)} className="h-8 text-[13px]">
                            {INVITE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLES[r].label}
                              </option>
                            ))}
                          </Select>
                        </div>
                        {p.invitePending ? (
                          <Button size="sm" variant="secondary" onClick={() => act(() => api(`/team/${p.id}/resend`, { method: "POST", body: {} }), `Invitation sent again to ${p.email}.`)}>
                            Resend invite
                          </Button>
                        ) : (
                          <Button size="sm" variant="secondary" onClick={() => act(() => api(`/team/${p.id}`, { method: "PATCH", body: { status: p.status === "active" ? "suspended" : "active" } }), p.status === "active" ? `${p.fullName} can't sign in any more.` : `${p.fullName} can sign in again.`)}>
                            {p.status === "active" ? "Turn off access" : "Turn access on"}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setRemoving(p)}>
                          Remove
                        </Button>
                      </span>
                    ) : (
                      <Badge tone={p.role === "owner" ? "green" : "gray"}>{ROLES[p.role].label}</Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <div className="grid gap-4 px-5 py-5 text-sm sm:grid-cols-4 sm:px-6">
            {(Object.keys(ROLES) as Role[]).map((r) => (
              <div key={r}>
                <p className="font-semibold text-ink-900">{ROLES[r].label}</p>
                <p className="mt-1 text-ink-500">{ROLES[r].hint}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <InviteModal
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={async (m) => {
          setInviting(false);
          await Promise.all([load(), refresh()]);
          setNotice(`Invitation sent to ${m.email}. The link works for 7 days.`);
        }}
      />

      <Modal open={Boolean(removing)} title={`Remove ${removing?.fullName ?? ""}?`} onClose={() => setRemoving(null)}>
        <p className="text-sm text-ink-600">They lose access straight away and are signed out everywhere. What they did stays in the history.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            Keep them
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              const p = removing!;
              setRemoving(null);
              act(() => api(`/team/${p.id}`, { method: "DELETE" }), `${p.fullName} was removed from the team.`);
            }}
          >
            Remove
          </Button>
        </div>
      </Modal>
    </>
  );
}

function InviteModal({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: (m: Member) => void }) {
  const [role, setRole] = useState<Exclude<Role, "owner">>("developer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      onInvited(await api<Member>("/team", { method: "POST", body: { fullName: String(f.get("fullName")).trim(), email: String(f.get("email")).trim(), role } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Invite someone" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Full name">{(id) => <Input id={id} name="fullName" required minLength={2} maxLength={100} placeholder="Hodan Ali" />}</Field>
        <Field label="Email" hint="They get a link to set their password.">
          {(id) => <Input id={id} name="email" type="email" required placeholder="hodan@yourshop.so" />}
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-ink-800">Role</legend>
          {INVITE_ROLES.map((r) => (
            <label key={r} className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ring-1 ${role === r ? "bg-navy-50 ring-navy-300" : "ring-ink-200 hover:bg-ink-50"}`}>
              <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="mt-1 accent-navy-700" />
              <span>
                <span className="block text-sm font-medium text-ink-900">{ROLES[r].label}</span>
                <span className="block text-xs text-ink-500">{ROLES[r].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Send invitation
          </Button>
        </div>
      </form>
    </Modal>
  );
}
