"use client";

import Image from "next/image";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { API_URL } from "@/lib/api";
import { formatMoney } from "@/lib/money";

type Method = { code: string; name: string; type: "mobile_money" | "card" | "bank"; logo: string | null };
type Checkout = {
  id: string;
  status: "open" | "paid" | "expired";
  mode: "test" | "live";
  amount: number;
  currency: string;
  description: string | null;
  reference: string | null;
  merchant: { name: string };
  methods: Method[];
  successUrl: string | null;
  cancelUrl: string | null;
  expiresAt: string;
  payment: { id: string; status: string; method: string; phone: string | null; failure: { code: string; message: string } | null; expiresAt: string } | null;
};

// Example numbers per gateway, so customers see the format their operator expects.
const PHONE_HINT: Record<string, string> = { evc_plus: "+252 61 234 5678", zaad: "+252 63 444 1234", sahal: "+252 90 777 1234", mpesa: "+254 712 345 678" };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}/checkout${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const first = data?.fields ? Object.values(data.fields as Record<string, string[]>).flat()[0] : null;
    throw new Error(first || data?.message || "Something went wrong. Please try again.");
  }
  return data as T;
}

export function HostedCheckout() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<Checkout | null>(null);
  const [loadError, setLoadError] = useState("");
  const [method, setMethod] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await call<Checkout>(`/${id}`);
      setC(data);
      setMethod((m) => m || data.methods[0]?.code || "");
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    call<Checkout>(`/${id}`)
      .then((data) => {
        setC(data);
        setMethod((m) => m || data.methods[0]?.code || "");
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);

  // While the customer approves on their phone, check every 2 seconds.
  const waiting = c?.payment?.status === "pending";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [waiting, load]);

  // After paying, go back to the business's site.
  useEffect(() => {
    if (c?.status !== "paid" || !c.successUrl) return;
    const t = setTimeout(() => window.location.assign(c.successUrl!), 4000);
    return () => clearTimeout(t);
  }, [c?.status, c?.successUrl]);

  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setC(await call<Checkout>(`/${id}/pay`, { method, phone }));
      setRetrying(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!c) {
    return (
      <Frame>
        {loadError ? <Message tone="red" title="Payment page not found" body="Check the link, or ask the business for a new one." /> : <div className="grid place-items-center py-24"><Spinner /></div>}
      </Frame>
    );
  }

  const chosen = c.methods.find((m) => m.code === method);
  const amount = formatMoney(c.amount, c.currency);
  const lastFailed = c.payment && ["failed", "expired"].includes(c.payment.status) && !retrying;

  return (
    <Frame test={c.mode === "test"}>
      {/* Who is asking for what */}
      <div className="border-b border-ink-100 px-6 pt-6 pb-5 sm:px-8">
        <p className="text-sm font-medium text-ink-500">{c.merchant.name}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight text-navy-900 tabular-nums">{amount}</p>
        {c.description ? <p className="mt-1.5 text-sm text-ink-600">{c.description}</p> : null}
      </div>

      <div className="px-6 py-6 sm:px-8">
        {c.status === "paid" ? (
          <Message
            tone="green"
            title="Payment complete"
            body={`${c.merchant.name} received ${amount}. You can close this page.`}
            action={c.successUrl ? <a href={c.successUrl} className={primaryButton}>Return to {c.merchant.name}</a> : null}
            note={c.successUrl ? "Taking you back automatically…" : undefined}
          />
        ) : c.status === "expired" ? (
          <Message tone="gray" title="This payment page has expired" body={`Ask ${c.merchant.name} for a new payment link.`} />
        ) : waiting && c.payment ? (
          <Waiting payment={c.payment} amount={amount} methodName={c.methods.find((m) => m.code === c.payment!.method)?.name ?? "your wallet"} />
        ) : lastFailed ? (
          <Message
            tone="red"
            title={c.payment!.status === "expired" ? "No answer from the phone" : "The payment didn't go through"}
            body={c.payment!.failure?.message ?? "Please try again."}
            action={
              <button type="button" className={primaryButton} onClick={() => setRetrying(true)}>
                Try again
              </button>
            }
          />
        ) : c.methods.length === 0 ? (
          <Message tone="gray" title="No way to pay right now" body={`None of ${c.merchant.name}'s payment methods are available at the moment. Please try again later.`} />
        ) : (
          <form onSubmit={pay} className="grid gap-5">
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-semibold text-ink-900">Pay with</legend>
              <div className="grid grid-cols-2 gap-2">
                {c.methods.map((m) => (
                  <label
                    key={m.code}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors ${method === m.code ? "border-navy-700 bg-navy-50/60 ring-1 ring-navy-700" : "border-ink-200 hover:border-ink-300"}`}
                  >
                    <input type="radio" name="method" value={m.code} checked={method === m.code} onChange={() => setMethod(m.code)} className="sr-only" />
                    <span className="grid h-9 w-11 shrink-0 place-items-center rounded-lg bg-white ring-1 ring-ink-100">
                      {m.logo ? (
                        <Image src={m.logo} alt="" width={64} height={36} className="h-4 w-auto max-w-[85%] object-contain" style={{ width: "auto" }} />
                      ) : (
                        <span className="text-[10px] font-bold text-navy-800">{m.name.slice(0, 4).toUpperCase()}</span>
                      )}
                    </span>
                    <span className="min-w-0 text-sm font-medium text-ink-900">{m.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {chosen?.type === "card" ? (
              <p className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600">Card payments open soon. Please choose a mobile wallet for now.</p>
            ) : (
              <div className="grid gap-1.5">
                <label htmlFor="phone" className="text-sm font-semibold text-ink-900">
                  {chosen?.name ?? "Wallet"} phone number
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={PHONE_HINT[method] ?? "+252 61 234 5678"}
                  className="h-12 w-full rounded-xl border border-ink-200 bg-white px-4 text-base text-ink-900 placeholder:text-ink-400 focus:border-navy-600 focus:ring-4 focus:ring-navy-600/10 focus:outline-none"
                />
                <p className="text-xs text-ink-500">You&apos;ll get a prompt on this phone to approve with your PIN.</p>
              </div>
            )}

            {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{error}</p> : null}

            <button type="submit" disabled={busy || chosen?.type === "card"} className={`${primaryButton} h-12 w-full text-base`}>
              {busy ? <Spinner light /> : null}
              Pay {amount}
            </button>

            {c.mode === "test" ? (
              <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200">
                <strong>Test mode.</strong> No real money moves. The phone&apos;s last digits choose the result: <span className="font-mono">0001</span> not enough money,{" "}
                <span className="font-mono">0002</span> cancelled, <span className="font-mono">0003</span> no answer, anything else succeeds.
              </div>
            ) : null}
          </form>
        )}
      </div>

      {c.status === "open" && c.cancelUrl && !waiting ? (
        <div className="border-t border-ink-100 px-6 py-4 text-center sm:px-8">
          <a href={c.cancelUrl} className="text-sm font-medium text-ink-500 hover:text-ink-800">
            Cancel and return to {c.merchant.name}
          </a>
        </div>
      ) : null}
    </Frame>
  );
}

const primaryButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-navy-800 px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 disabled:cursor-not-allowed disabled:bg-navy-800/40";

function Frame({ children, test = false }: { children: React.ReactNode; test?: boolean }) {
  return (
    <div className="min-h-screen bg-ink-50 px-4 py-8 sm:py-14">
      <div className="mx-auto w-full max-w-md">
        {test ? <p className="mb-3 text-center text-xs font-semibold tracking-wider text-amber-700 uppercase">Test payment · no real money</p> : null}
        <main className="overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-xl shadow-navy-900/5">{children}</main>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-ink-400">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5V11Z" />
          </svg>
          Secured by
          <Image src="/logo.png" alt="imaraPay" width={784} height={172} className="h-3.5 w-auto opacity-70" style={{ width: "auto" }} />
        </p>
      </div>
    </div>
  );
}

function Waiting({ payment, amount, methodName }: { payment: NonNullable<Checkout["payment"]>; amount: string; methodName: string }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((new Date(payment.expiresAt).getTime() - Date.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="grid justify-items-center gap-4 py-4 text-center">
      <span className="relative grid h-20 w-20 place-items-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/20" />
        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm3 17h2" />
          </svg>
        </span>
      </span>
      <div>
        <p className="text-lg font-semibold text-ink-900">Approve on your phone</p>
        <p className="mt-1 text-sm text-ink-600">
          We sent a {methodName} prompt to <span className="font-medium text-ink-900">{payment.phone}</span>. Enter your PIN to pay {amount}.
        </p>
      </div>
      <p className="text-xs text-ink-400 tabular-nums">
        Waiting for your answer · {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </p>
    </div>
  );
}

function Message({ tone, title, body, action, note }: { tone: "green" | "red" | "gray"; title: string; body: string; action?: React.ReactNode; note?: string }) {
  const icon = {
    green: { ring: "bg-brand-50 text-brand-700 ring-brand-200", d: "M5 12.5l4.5 4.5L19 7.5" },
    red: { ring: "bg-red-50 text-red-700 ring-red-200", d: "M12 8v5m0 3.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" },
    gray: { ring: "bg-ink-100 text-ink-600 ring-ink-200", d: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" },
  }[tone];
  return (
    <div className="grid justify-items-center gap-4 py-4 text-center">
      <span className={`grid h-14 w-14 place-items-center rounded-full ring-1 ${icon.ring}`}>
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon.d} />
        </svg>
      </span>
      <div>
        <p className="text-lg font-semibold text-ink-900">{title}</p>
        <p className="mt-1 text-sm text-ink-600">{body}</p>
      </div>
      {action}
      {note ? <p className="text-xs text-ink-400">{note}</p> : null}
    </div>
  );
}

function Spinner({ light = false }: { light?: boolean }) {
  return <span className={`h-4 w-4 animate-spin rounded-full border-2 border-t-transparent ${light ? "border-white" : "border-navy-700"}`} />;
}
