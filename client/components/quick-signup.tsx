"use client";

import { useState, type FormEvent } from "react";
import { SIGN_IN_URL, signUpUrl } from "@/lib/links";

const COUNTRIES: [string, string][] = [
  ["SO", "Somalia"],
  ["KE", "Kenya"],
  ["UG", "Uganda"],
  ["TZ", "Tanzania"],
  ["RW", "Rwanda"],
  ["ET", "Ethiopia"],
  ["DJ", "Djibouti"],
];

const field =
  "h-12 w-full min-w-0 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-[15px] text-white placeholder:text-brand-100/70 outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-400/30";

/** Starts sign-up on the website, then continues on the dashboard with these fields filled in. */
export function QuickSignup() {
  const [error, setError] = useState("");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const business = String(f.get("business") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("Enter a valid work email.");
    if (business.length < 2) return setError("Enter your business name.");
    window.location.assign(signUpUrl({ email, business, country: String(f.get("country") ?? "SO") }));
  }

  return (
    <form onSubmit={submit} noValidate className="grid w-full gap-3 rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-6 lg:max-w-md">
      <p className="text-base font-semibold text-white">Create your free account</p>
      <label className="sr-only" htmlFor="qs-email">
        Work email
      </label>
      <input id="qs-email" name="email" type="email" autoComplete="email" placeholder="Work email" className={field} />
      <label className="sr-only" htmlFor="qs-business">
        Business name
      </label>
      <input id="qs-business" name="business" autoComplete="organization" placeholder="Business name" className={field} />
      <label className="sr-only" htmlFor="qs-country">
        Country
      </label>
      <select id="qs-country" name="country" defaultValue="SO" className={`${field} appearance-none`}>
        {COUNTRIES.map(([c, n]) => (
          <option key={c} value={c} className="text-ink-900">
            {n}
          </option>
        ))}
      </select>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      <button type="submit" className="h-12 rounded-full bg-white text-[15px] font-semibold text-brand-800 transition-colors hover:bg-brand-50">
        Get started free
      </button>
      <p className="text-center text-xs text-brand-100">
        By signing up, you agree to our{" "}
        <a href="/legal/terms" className="font-medium text-white underline underline-offset-2">
          Terms of Service
        </a>{" "}
        and{" "}
        <a href="/legal/privacy" className="font-medium text-white underline underline-offset-2">
          Privacy Policy
        </a>
        .
      </p>
      <p className="text-center text-xs text-brand-100">
        Test keys straight away. Already have an account?{" "}
        <a href={SIGN_IN_URL} className="font-medium text-white underline underline-offset-2">
          Sign in
        </a>
      </p>
    </form>
  );
}
