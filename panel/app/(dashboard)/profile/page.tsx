"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { ROLES } from "@/lib/format";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, PageHeader } from "@/components/ui";

type Profile = { id: string; fullName: string; email: string; phone: string | null; emailVerified: boolean };
type Status = { tone: "green" | "red"; text: string } | null;

/** One card with its own form, message and save button. */
function FormCard({ title, description, button, onSubmit, children }: { title: string; description: string; button: string; onSubmit: (f: FormData, form: HTMLFormElement) => Promise<string>; children: ReactNode }) {
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ tone: "green", text: await onSubmit(new FormData(form), form) });
    } catch (err) {
      setStatus({ tone: "red", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <form onSubmit={submit} className="grid gap-5 px-5 py-6 sm:px-6">
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        {children}
        <div>
          <Button type="submit" loading={busy}>
            {button}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  const { me, refresh } = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    api<Profile>("/profile").then(setProfile).catch(() => {});
  }, []);

  return (
    <>
      <PageHeader title="Your profile" description={`Your own sign-in details for ${me.merchant.tradingName || me.merchant.legalName}. Your role is ${ROLES[me.user.role].label.toLowerCase()}.`} />

      <div className="grid gap-6">
        <FormCard
          title="Name and phone"
          description="Shown to your team and in the activity history."
          button="Save"
          onSubmit={async (f) => {
            setProfile(await api<Profile>("/profile", { method: "PATCH", body: { fullName: String(f.get("fullName")).trim(), phone: String(f.get("phone") ?? "").trim() } }));
            await refresh();
            return "Saved.";
          }}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name">{(id) => <Input id={id} name="fullName" defaultValue={me.user.fullName} required minLength={2} maxLength={100} />}</Field>
            <Field label="Phone (optional)">{(id) => <Input id={id} name="phone" key={profile?.phone ?? ""} defaultValue={profile?.phone ?? ""} placeholder="+252 61 234 5678" maxLength={30} />}</Field>
          </div>
        </FormCard>

        <FormCard
          title="Email"
          description="Where invitations, receipts and security emails go. A new address must be confirmed."
          button="Change email"
          onSubmit={async (f, form) => {
            const updated = await api<Profile>("/profile/email", { method: "POST", body: { email: String(f.get("email")).trim(), currentPassword: String(f.get("currentPassword")) } });
            setProfile(updated);
            form.reset();
            await refresh();
            return `Check ${updated.email}: open the link we sent to confirm it. Sign in with the new email from now on.`;
          }}
        >
          <p className="flex flex-wrap items-center gap-2 text-sm text-ink-700">
            Now: <span className="font-medium text-ink-900">{me.user.email}</span>
            {me.user.emailVerified ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">Not confirmed</Badge>}
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="New email">{(id) => <Input id={id} name="email" type="email" required autoComplete="email" />}</Field>
            <Field label="Your current password">{(id) => <Input id={id} name="currentPassword" type="password" required autoComplete="current-password" />}</Field>
          </div>
        </FormCard>

        <FormCard
          title="Password"
          description="Changing it signs you out on every other device. You stay signed in here."
          button="Change password"
          onSubmit={async (f, form) => {
            if (f.get("newPassword") !== f.get("confirm")) throw new Error("The two new passwords don't match.");
            await api("/profile/password", { method: "POST", body: { currentPassword: String(f.get("currentPassword")), newPassword: String(f.get("newPassword")) } });
            form.reset();
            return "Password changed. Other devices were signed out.";
          }}
        >
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Current password">{(id) => <Input id={id} name="currentPassword" type="password" required autoComplete="current-password" />}</Field>
            <Field label="New password" hint="Your new password needs at least 10 characters.">
              {(id) => <Input id={id} name="newPassword" type="password" required minLength={10} autoComplete="new-password" />}
            </Field>
            <Field label="New password again">{(id) => <Input id={id} name="confirm" type="password" required minLength={10} autoComplete="new-password" />}</Field>
          </div>
        </FormCard>
      </div>
    </>
  );
}
