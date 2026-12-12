"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { API_URL, SIGN_UP_URL } from "@/lib/links";

type Price = { currency: string | null; percent_bps: number; fixed_amount: number; min_fee: number; max_fee: number | null };
type Method = { code: string; name: string; operator: string; country: string; currencies: string[]; logo: string | null; available: boolean; prices: Price[] };

const DECIMALS: Record<string, number> = { USD: 2, KES: 2, UGX: 0, TZS: 2, RWF: 0, ETB: 2, SOS: 2 };
const COUNTRY: Record<string, string> = { SO: "Somalia", KE: "Kenya", UG: "Uganda", TZ: "Tanzania", RW: "Rwanda", ET: "Ethiopia", DJ: "Djibouti" };
const EXAMPLE: Record<string, string> = { USD: "100", KES: "10000", UGX: "350000", TZS: "250000", RWF: "120000", ETB: "5000", SOS: "500000" };
/** Typical monthly volume per currency (about 100 payments of the example amount). */
const VOLUME: Record<string, string> = { USD: "10000", KES: "1000000", UGX: "35000000", TZS: "25000000", RWF: "12000000", ETB: "500000", SOS: "50000000" };
/** Above roughly $50,000 a month, point people to sales for a custom rate. */
const CUSTOM_RATE_FROM: Record<string, number> = { USD: 5_000_000, KES: 650_000_000, UGX: 18_500_000_000, TZS: 13_000_000_000, RWF: 7_000_000_000, ETB: 300_000_000, SOS: 2_850_000_000 };

function format(minor: number, currency: string) {
  const d = DECIMALS[currency] ?? 2;
  const n = (minor / 10 ** d).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return currency === "USD" ? `$${n}` : `${currency} ${n}`;
}

function toMinor(input: string, currency: string): number | null {
  const d = DECIMALS[currency] ?? 2;
  const clean = input.replace(/,/g, "").trim();
  if (!clean || !/^\d+(\.\d+)?$/.test(clean)) return null;
  const v = Math.round(Number(clean) * 10 ** d);
  return v > 0 && v < 1e13 ? v : null;
}

/** Same rounding as the server: half up, integer maths, then min / max / never more than the amount. */
function feeFor(p: Price, amount: number) {
  let fee = Math.floor((amount * p.percent_bps + 5000) / 10000) + p.fixed_amount;
  fee = Math.max(fee, p.min_fee);
  if (p.max_fee !== null) fee = Math.min(fee, p.max_fee);
  return Math.min(fee, amount);
}

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

export function FeeCalculator() {
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("evc_plus");
  const [currency, setCurrency] = useState("USD");
  const [amount, setAmount] = useState("100");
  const [volume, setVolume] = useState("10000");

  useEffect(() => {
    fetch(`${API_URL}/public/pricing`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { data: Method[] }) => setMethods(d.data))
      .catch(() => setFailed(true));
  }, []);

  const method = methods?.find((m) => m.code === code) ?? methods?.[0];
  const price = method && (method.prices.find((p) => p.currency === currency) ?? method.prices.find((p) => p.currency === null));
  const minor = toMinor(amount, currency);
  const fee = price && minor ? feeFor(price, minor) : null;

  // Monthly view: volume split into payments of the typical size, so fixed fees and min/max apply per payment.
  const volumeMinor = toMinor(volume, currency);
  const payments = minor && volumeMinor ? Math.max(1, Math.round(volumeMinor / minor)) : null;
  const monthlyFee = price && payments && minor && volumeMinor ? Math.min(volumeMinor, Math.round((feeFor(price, minor) / minor) * volumeMinor)) : null;
  const custom = volumeMinor !== null && volumeMinor >= (CUSTOM_RATE_FROM[currency] ?? Infinity);

  const byCountry = useMemo(() => {
    const groups: Record<string, Method[]> = {};
    for (const m of methods ?? []) (groups[m.country] ??= []).push(m);
    return Object.entries(groups);
  }, [methods]);

  function pick(m: Method) {
    setCode(m.code);
    if (!m.currencies.includes(currency)) {
      setCurrency(m.currencies[0]);
      setAmount(EXAMPLE[m.currencies[0]] ?? "100");
      setVolume(VOLUME[m.currencies[0]] ?? "10000");
    }
  }

  return (
    <div className="grid overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-[0_24px_60px_-28px_rgba(15,19,34,0.22)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* Inputs */}
      <div className="grid content-start gap-6 p-6 sm:p-8">
        <div className="grid gap-2">
          <label htmlFor="calc-amount" className="text-sm font-medium text-ink-800">
            Typical payment
          </label>
          <div className="flex items-stretch overflow-hidden rounded-2xl border border-ink-200 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
            <input
              id="calc-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-2xl font-semibold tracking-tight text-ink-900 tabular-nums outline-none"
              aria-describedby="calc-hint"
            />
            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setAmount(EXAMPLE[e.target.value] ?? "100");
                setVolume(VOLUME[e.target.value] ?? "10000");
              }}
              className="border-l border-ink-200 bg-ink-50 px-3 text-sm font-semibold text-ink-800 outline-none"
            >
              {(method?.currencies ?? ["USD"]).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {amount && !minor ? (
            <p id="calc-hint" className="text-xs text-red-700">
              Enter an amount, for example {EXAMPLE[currency]}.
            </p>
          ) : (
            <p id="calc-hint" className="text-xs text-ink-500">
              One customer payment.
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <label htmlFor="calc-volume" className="text-sm font-medium text-ink-800">
            Monthly volume
          </label>
          <div className="flex items-stretch overflow-hidden rounded-2xl border border-ink-200 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
            <input
              id="calc-volume"
              inputMode="decimal"
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              className="min-w-0 flex-1 bg-transparent px-4 py-3 text-xl font-semibold tracking-tight text-ink-900 tabular-nums outline-none"
              aria-describedby="calc-volume-hint"
            />
            <span className="grid place-items-center border-l border-ink-200 bg-ink-50 px-4 text-sm font-semibold text-ink-600">{currency}</span>
          </div>
          {volume && !volumeMinor ? (
            <p id="calc-volume-hint" className="text-xs text-red-700">
              Enter how much you take in a month, for example {VOLUME[currency]}.
            </p>
          ) : (
            <p id="calc-volume-hint" className="text-xs text-ink-500">
              {payments ? `About ${payments.toLocaleString("en-US")} payment${payments === 1 ? "" : "s"} a month.` : "Total your customers pay in a month."}
            </p>
          )}
        </div>

        <fieldset className="grid gap-4">
          <legend className="mb-2 text-sm font-medium text-ink-800">Payment method</legend>
          {failed ? (
            <p className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600">
              Live prices couldn&apos;t load right now. See the{" "}
              <Link href="/pricing" className="font-medium text-brand-700 underline">
                pricing page
              </Link>
              .
            </p>
          ) : !methods ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="h-14 animate-pulse rounded-xl bg-ink-50" />
              ))}
            </div>
          ) : (
            byCountry.map(([country, list]) => (
              <div key={country} className="grid gap-2">
                <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase">{COUNTRY[country] ?? country}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {list.map((m) => {
                    const on = m.code === method?.code;
                    return (
                      <button
                        key={m.code}
                        type="button"
                        aria-pressed={on}
                        disabled={!m.available}
                        onClick={() => pick(m)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
                          on ? "border-brand-600 bg-brand-50/60 ring-1 ring-brand-600" : "border-ink-200 hover:border-ink-300"
                        }`}
                      >
                        <span className="grid h-8 w-10 shrink-0 place-items-center rounded-lg bg-white ring-1 ring-ink-100">
                          {m.logo ? (
                            <Image src={m.logo} alt="" width={72} height={40} className="h-4 w-auto max-w-[80%] object-contain" style={{ width: "auto" }} />
                          ) : (
                            <span className="text-[10px] font-bold text-ink-700">{m.name.slice(0, 4).toUpperCase()}</span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink-900">{m.name}</span>
                          <span className="block truncate text-[11px] text-ink-500">{m.available ? m.currencies.join(" · ") : "Maintenance"}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </fieldset>
      </div>

      {/* Result */}
      <div className="flex flex-col justify-between gap-8 bg-ink-950 p-6 text-white sm:p-8">
        <div>
          <p className="text-sm text-ink-400">You receive per payment</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl" aria-live="polite">
            {minor && fee !== null ? format(minor - fee, currency) : "—"}
          </p>
          <dl className="mt-8 grid gap-3 border-t border-white/10 pt-6 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-400">Customer pays</dt>
              <dd className="tabular-nums">{minor ? format(minor, currency) : "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-400">
                ImaraPay fee
                {price ? (
                  <span className="text-ink-500">
                    {" "}
                    ({pct(price.percent_bps)}
                    {price.fixed_amount ? ` + ${format(price.fixed_amount, currency)}` : ""})
                  </span>
                ) : null}
              </dt>
              <dd className="tabular-nums">{fee !== null ? `− ${format(fee, currency)}` : "—"}</dd>
            </div>
          </dl>

          <div className="mt-6 rounded-2xl bg-white/[0.05] p-5 ring-1 ring-white/10">
            <p className="text-xs font-semibold tracking-wider text-ink-400 uppercase">Each month</p>
            <dl className="mt-3 grid gap-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-400">Volume</dt>
                <dd className="tabular-nums">{volumeMinor ? format(volumeMinor, currency) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-400">ImaraPay fees</dt>
                <dd className="tabular-nums">{monthlyFee !== null ? `− ${format(monthlyFee, currency)}` : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-white/10 pt-3 text-base font-semibold">
                <dt>You receive</dt>
                <dd className="text-brand-400 tabular-nums">{volumeMinor && monthlyFee !== null ? format(volumeMinor - monthlyFee, currency) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 text-xs">
                <dt className="text-ink-500">Fees per year</dt>
                <dd className="text-ink-300 tabular-nums">{monthlyFee !== null ? format(monthlyFee * 12, currency) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 text-xs">
                <dt className="text-ink-500">Setup or monthly fees</dt>
                <dd className="text-brand-400">None</dd>
              </div>
            </dl>
            {custom ? (
              <p className="mt-4 rounded-xl bg-brand-500/10 px-3 py-2.5 text-xs text-brand-300 ring-1 ring-brand-400/30">
                At this volume you can get a lower custom rate.{" "}
                <Link href="/contact" className="font-semibold text-white underline underline-offset-2">
                  Talk to sales
                </Link>
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-3">
          <a href={SIGN_UP_URL} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-500 px-6 text-[15px] font-semibold text-ink-950 transition-colors hover:bg-brand-400">
            Create a free account
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
          <p className="text-center text-xs text-ink-500">Estimate at standard rates. Monthly fees assume payments of the typical size.</p>
        </div>
      </div>
    </div>
  );
}
