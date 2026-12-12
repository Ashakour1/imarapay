"use client";

import { FormEvent, useState } from "react";
import { Button } from "./ui";
import { API_URL } from "@/lib/links";

const countries = ["Kenya", "Uganda", "Tanzania", "Rwanda", "Somalia", "Ethiopia", "South Sudan", "Other"];
const volumes = ["Under $10k", "$10k – $100k", "$100k – $1M", "$1M+"];

const fieldClass =
  "mt-2 w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/public/contact`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          first_name: f.get("first"),
          last_name: f.get("last"),
          email: f.get("email"),
          company: f.get("company") || undefined,
          country: f.get("country") || undefined,
          volume: f.get("volume") || undefined,
          message: f.get("message"),
          website: f.get("website") || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error?.message ?? "We couldn't send your message. Try again.");
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof TypeError ? "We couldn't reach ImaraPay. Check your connection and try again." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-8">
        <p className="text-lg font-semibold text-ink-900">Message received.</p>
        <p className="mt-2 text-sm leading-6 text-ink-600">A teammate will reply within one business day. For urgent production issues, email support@getimarapay.com.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="relative rounded-2xl border border-ink-100 bg-white p-6 shadow-sm shadow-ink-900/[0.03] sm:p-8">
      {error ? <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
      {/* Spam trap: hidden from people, bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-ink-800">
          First name *
          <input required name="first" className={fieldClass} />
        </label>
        <label className="text-sm font-medium text-ink-800">
          Last name *
          <input required name="last" className={fieldClass} />
        </label>
        <label className="text-sm font-medium text-ink-800 sm:col-span-2">
          Work email *
          <input required type="email" name="email" className={fieldClass} />
        </label>
        <label className="text-sm font-medium text-ink-800">
          Company
          <input name="company" className={fieldClass} />
        </label>
        <label className="text-sm font-medium text-ink-800">
          Country
          <select name="country" className={fieldClass} defaultValue="Kenya">
            {countries.map((country) => (
              <option key={country}>{country}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-ink-800 sm:col-span-2">
          Monthly volume
          <select name="volume" className={fieldClass} defaultValue={volumes[0]}>
            {volumes.map((volume) => (
              <option key={volume}>{volume}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-ink-800 sm:col-span-2">
          How can we help?
          <textarea required name="message" rows={5} className={fieldClass} />
        </label>
      </div>
      <p className="mt-4 text-xs text-ink-500">
        By submitting, you agree to our <a className="font-medium text-brand-700 hover:text-brand-800" href="/legal/privacy">privacy policy</a>.
      </p>
      <div className="mt-6">
        <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</Button>
      </div>
    </form>
  );
}
