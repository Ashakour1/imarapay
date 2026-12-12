"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { adminApi } from "@/lib/api";
import { Alert, Button } from "@/components/ui";

const facts = [
  { icon: "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4", title: "Role-based access", body: "Compliance, finance and support each see only what their role needs." },
  { icon: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h4", title: "Every action is logged", body: "Approvals, refunds and changes are written to the audit log with your name." },
  { icon: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", title: "Sessions end after 8 hours", body: "Sign out on shared computers. Resetting a password signs out every device." },
];

function Icon({ d, className = "h-4 w-4" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const inputClass =
  "h-11 w-full rounded-lg border border-ink-200 bg-white pr-3 pl-10 text-sm text-ink-900 placeholder:text-ink-400 transition focus:border-navy-500 focus:ring-4 focus:ring-navy-500/10 focus:outline-none";

export default function AdminLoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await adminApi("/auth/login", { method: "POST", body: { email: f.get("email"), password: f.get("password") } });
      router.replace("/admin/overview");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"));

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      {/* Left: console identity */}
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-40 h-[520px] w-[520px] rounded-full bg-brand-500/20 blur-3xl" />

        <div className="relative flex items-center gap-2.5">
          <Image src="/logo-dark.png" alt="imaraPay" width={784} height={172} className="h-8 w-auto" style={{ width: "auto" }} priority />
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-white/80 uppercase ring-1 ring-white/15">Console</span>
        </div>

        <div className="relative max-w-md">
          <p className="text-sm font-medium text-brand-400">Platform operations</p>
          <h2 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-balance">Review businesses, watch payments and settle every shilling.</h2>
          <ul className="mt-10 grid gap-6">
            {facts.map((f) => (
              <li key={f.title} className="flex gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-brand-400 ring-1 ring-white/10">
                  <Icon d={f.icon} />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{f.title}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-navy-200">{f.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-navy-300">Restricted system. Access is for authorised ImaraPay staff only.</p>
      </aside>

      {/* Right: form */}
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="flex items-center justify-between lg:justify-end">
          <Image src="/logo.png" alt="imaraPay" width={784} height={172} className="h-7 w-auto lg:hidden" style={{ width: "auto" }} priority />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
            <Icon d="M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Z" className="h-3.5 w-3.5" />
            Staff only
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Sign in to the console</h1>
          <p className="mt-1.5 text-sm text-ink-500">Use your ImaraPay staff account.</p>

          <form onSubmit={onSubmit} className="mt-8 grid gap-5">
            {error ? <Alert>{error}</Alert> : null}

            <div className="grid gap-1.5">
              <label htmlFor="email" className="text-sm font-medium text-ink-800">
                Staff email
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-ink-400">
                  <Icon d="M3 6h18v12H3V6Zm0 0 9 7 9-7" />
                </span>
                <input id="email" name="email" type="email" autoComplete="username" required placeholder="name@imarapay.africa" className={inputClass} />
              </div>
            </div>

            <div className="grid gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-ink-800">
                  Password
                </label>
                <Link href="/admin/forgot-password" className="text-sm font-medium text-navy-700 hover:text-navy-900">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-ink-400">
                  <Icon d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5V11Zm7 4v2" />
                </span>
                <input
                  id="password"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  onKeyDown={onKey}
                  onKeyUp={onKey}
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-1 my-1 grid w-9 place-items-center rounded-md text-ink-400 hover:bg-ink-50 hover:text-ink-700"
                >
                  <Icon
                    d={
                      show
                        ? "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-2.6 3.7M6.6 6.6C4.4 8 2.8 10.1 2 12c1 2.5 5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"
                        : "M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
                    }
                  />
                </button>
              </div>
              {caps ? <p className="text-xs font-medium text-amber-700">Caps Lock is on.</p> : null}
            </div>

            <Button type="submit" loading={busy} className="mt-1 h-11 w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-8 flex items-start gap-3 rounded-xl bg-ink-50 p-4 text-xs leading-relaxed text-ink-600">
            <Icon d="M12 8v4m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" className="mt-px h-4 w-4 shrink-0 text-ink-400" />
            <span>
              Running a business on ImaraPay?{" "}
              <Link href="/login" className="font-medium text-navy-700 hover:text-navy-900">
                Sign in to your dashboard
              </Link>{" "}
              instead.
            </span>
          </div>
        </div>

        <p className="text-center text-xs text-ink-400">Your IP address and sign-in time are recorded.</p>
      </main>
    </div>
  );
}
