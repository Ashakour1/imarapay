"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { AuthFrame } from "@/components/auth-frame";
import { Alert, Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/auth/login", {
        method: "POST",
        body: { email: form.get("email"), password: form.get("password") },
      });
      router.replace("/overview");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title="Sign in"
      subtitle="Welcome back to your ImaraPay dashboard."
      footer={
        <>
          New to ImaraPay?{" "}
          <Link href="/register" className="font-medium text-navy-700 hover:text-navy-900">
            Create a business account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Work email">{(id) => <Input id={id} name="email" type="email" autoComplete="email" required />}</Field>
        <Field label="Password">{(id) => <Input id={id} name="password" type="password" autoComplete="current-password" required />}</Field>
        <div className="-mt-2 text-right text-sm">
          <Link href="/forgot-password" className="font-medium text-navy-700 hover:text-navy-900">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={busy} className="mt-2 w-full">
          Sign in
        </Button>
      </form>
    </AuthFrame>
  );
}
