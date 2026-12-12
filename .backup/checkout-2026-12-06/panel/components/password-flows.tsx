"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { adminApi, api } from "@/lib/api";
import { AuthFrame } from "./auth-frame";
import { Alert, Button, Field, Input, Spinner } from "./ui";

type Audience = "merchant" | "staff";
const client = (a: Audience) => (a === "staff" ? adminApi : api);
const loginPath = (a: Audience) => (a === "staff" ? "/admin/login" : "/login");
const minLength = (a: Audience) => (a === "staff" ? 12 : 10);

/** Dark card used by the staff console's sign-in pages. */
export function StaffFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-ink-950 px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute top-[-20%] left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <Image src="/logo-dark.png" alt="imaraPay" width={784} height={172} className="h-8 w-auto" style={{ width: "auto" }} priority />
          <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase ring-1 ring-amber-400/30">Admin</span>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-ink-900">{title}</h1>
          <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Frame({ audience, title, subtitle, children }: { audience: Audience; title: string; subtitle: string; children: ReactNode }) {
  if (audience === "staff") return <StaffFrame title={title} subtitle={subtitle}>{children}</StaffFrame>;
  return (
    <AuthFrame
      title={title}
      subtitle={subtitle}
      footer={
        <Link href="/login" className="font-medium text-navy-700 hover:text-navy-900">
          ← Back to sign in
        </Link>
      }
    >
      {children}
    </AuthFrame>
  );
}

export function ForgotPassword({ audience }: { audience: Audience }) {
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setBusy(true);
    setError("");
    try {
      await client(audience)("/auth/forgot-password", { method: "POST", body: { email } });
      setSentTo(email);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Frame audience={audience} title="Reset your password" subtitle="We'll email you a link to choose a new password.">
      {sentTo ? (
        <div className="grid gap-4">
          <Alert tone="green">
            If <strong>{sentTo}</strong> has an account, a reset link is on its way. The link works for 60 minutes.
          </Alert>
          <Link href={loginPath(audience)} className="text-sm font-medium text-navy-700 hover:text-navy-900">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          {error ? <Alert>{error}</Alert> : null}
          <Field label={audience === "staff" ? "Staff email" : "Work email"}>{(id) => <Input id={id} name="email" type="email" autoComplete="email" required />}</Field>
          <Button type="submit" loading={busy} className="w-full">
            Send reset link
          </Button>
          {audience === "staff" ? (
            <Link href="/admin/login" className="text-center text-sm text-ink-500 hover:text-ink-800">
              Back to sign in
            </Link>
          ) : null}
        </form>
      )}
    </Frame>
  );
}

type TokenInfo = { valid: boolean; purpose?: "invite" | "password_reset"; email?: string; fullName?: string };

/** Used for both "reset password" and "accept invite": both set a password from an emailed link. */
export function SetPassword({ audience, kind }: { audience: Audience; kind: "reset" | "invite" }) {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [info, setInfo] = useState<TokenInfo | null>(token ? null : { valid: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    client(audience)<TokenInfo>(`/auth/token?token=${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch(() => setInfo({ valid: false }));
  }, [audience, token]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password !== f.get("confirm")) return setError("The two passwords don't match.");
    setBusy(true);
    setError("");
    try {
      await client(audience)("/auth/reset-password", { method: "POST", body: { token, password } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const invite = kind === "invite";
  const title = invite ? "Accept your invitation" : "Choose a new password";
  const subtitle = invite ? "Set a password to start using ImaraPay." : "Pick something you don't use anywhere else.";

  if (!info) return <Frame audience={audience} title={title} subtitle={subtitle}><Spinner /></Frame>;

  if (!info.valid) {
    return (
      <Frame audience={audience} title="This link has expired" subtitle="Links work once, and only for a limited time.">
        <div className="grid gap-4">
          <Alert tone="amber">
            {invite ? "Ask ImaraPay support to send you a new invitation." : "Request a new reset link and use the newest email."}
          </Alert>
          {!invite ? (
            <Link href={audience === "staff" ? "/admin/forgot-password" : "/forgot-password"} className="text-sm font-medium text-navy-700 hover:text-navy-900">
              Send a new link
            </Link>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (done) {
    return (
      <Frame audience={audience} title={invite ? "You're all set" : "Password changed"} subtitle="You can sign in with your new password.">
        <div className="grid gap-4">
          {!invite ? <Alert tone="green">For your safety, you&apos;ve been signed out on every other device.</Alert> : null}
          <Button className="w-full" onClick={() => router.replace(loginPath(audience))}>
            Sign in
          </Button>
        </div>
      </Frame>
    );
  }

  return (
    <Frame audience={audience} title={title} subtitle={subtitle}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="rounded-lg bg-ink-50 px-3 py-2.5 text-sm">
          {info.fullName ? <div className="font-medium text-ink-900">{info.fullName}</div> : null}
          <div className="text-ink-500">{info.email}</div>
        </div>
        {error ? <Alert>{error}</Alert> : null}
        <Field label="New password" hint={`At least ${minLength(audience)} characters.`}>
          {(id) => <Input id={id} name="password" type="password" autoComplete="new-password" minLength={minLength(audience)} required />}
        </Field>
        <Field label="Confirm password">{(id) => <Input id={id} name="confirm" type="password" autoComplete="new-password" required />}</Field>
        <Button type="submit" loading={busy} className="w-full">
          {invite ? "Set password" : "Save new password"}
        </Button>
      </form>
    </Frame>
  );
}
