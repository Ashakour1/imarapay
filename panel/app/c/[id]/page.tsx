"use client";

import Image from "next/image";
import { useParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { API_URL } from "@/lib/api";
import { formatMoney, methodInfo } from "@/lib/money";

// The hosted payment page. A business sends its customer here (/c/cs_…); no sign-in.

type Method = { code: string; name: string; logo: string | null; type: string };
type Payment = {
  id: string;
  status: string;
  method: string;
  phone: string | null;
  card: { brand: string; last4: string } | null;
  failure: string | null;
  failureCode: string | null;
  expiresAt: string;
  succeededAt: string | null;
};
type Billing = {
  name: string;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
};
type Checkout = {
  id: string;
  mode: "test" | "live";
  status: "open" | "paid" | "expired";
  amount: number;
  currency: string;
  description: string | null;
  product: {
    name?: string;
    description?: string;
    image?: string;
    quantity?: number;
  } | null;
  terms: string | null;
  termsUrl: string | null;
  business: string;
  methods: Method[];
  payment: Payment | null;
  billing: Billing | null;
  successUrl: string | null;
  cancelUrl: string | null;
};

// Failures in the customer's words (the server's messages are written for the business).
const FAILURES: Record<string, string> = {
  insufficient_funds: "Your wallet doesn't have enough money for this payment.",
  customer_cancelled: "The payment was cancelled on your phone.",
  expired: "The prompt timed out before you approved it.",
  declined: "Your wallet declined the payment.",
};

const CARD_FAILURES: Record<string, string> = {
  insufficient_funds: "Your card was declined: not enough funds.",
  customer_cancelled: "Your card was declined.",
  expired: "Your bank didn't confirm the payment in time.",
  declined: "Your card was declined.",
};

const failureText = (p: Payment) =>
  (p.card ? CARD_FAILURES : FAILURES)[p.failureCode ?? ""] ??
  p.failure ??
  "The payment was declined.";

// What the customer types, kept tidy: "4242 4242 4242 4242", "12/28", "123".
const cardNumber = (v: string) =>
  v
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(.{4})(?=.)/g, "$1 ");
const cardExpiry = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
const paidWith = (p: Payment) =>
  p.card
    ? `${p.card.brand} •••• ${p.card.last4}`
    : `${methodInfo(p.method).label}${p.phone ? ` · ${p.phone}` : ""}`;

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/checkout/${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(
      "Can't reach ImaraPay. Check your connection and try again.",
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      data.message ??
        Object.values(data.fields ?? {}).flat()[0] ??
        "Something went wrong. Try again.",
    );
  return data as T;
}

// "txn_etOb4bp6…" → "ETOB-4BP6"
const receiptNumber = (id: string) =>
  id
    .replace(/^txn_/, "")
    .slice(0, 8)
    .toUpperCase()
    .replace(/^(.{4})/, "$1-");

// One cell of the grouped card box (the box draws the border).
const CELL =
  "h-12 w-full min-w-0 bg-white px-3.5 text-[15px] text-ink-900 tabular-nums placeholder:text-ink-400 focus:outline-none";
const INPUT =
  "h-11 w-full rounded-md border border-ink-200 px-3.5 text-[15px] text-ink-900 shadow-xs placeholder:text-ink-400 focus:border-navy-600 focus:ring-3 focus:ring-navy-600/15 focus:outline-none";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export default function CheckoutPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Checkout />
    </Suspense>
  );
}

function Checkout() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<Checkout | null>(null);
  const [method, setMethod] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
  });
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [showAddress, setShowAddress] = useState(false);
  const [agree, setAgree] = useState(false);

  const load = useCallback(
    () =>
      call<Checkout>(id)
        .then((data) => {
          setC(data);
          // The customer picks the wallet themselves; only a card-only page starts on the card.
          setMethod((m) =>
            m || data.methods.some((x) => x.type !== "card")
              ? m
              : (data.methods[0]?.code ?? ""),
          );
          // Back after a reload: fill in what they typed last time.
          const b = data.billing;
          if (b)
            setForm((f) =>
              f.name
                ? f
                : {
                    ...f,
                    name: b.name,
                    email: b.email ?? "",
                    address: b.address ?? "",
                    city: b.city ?? "",
                    country: b.country ?? "",
                  },
            );
        })
        .catch((e) => setLoadError(e.message)),
    [id],
  );

  useEffect(() => {
    load();
  }, [load]);

  // While the prompt is on the customer's phone, check every 2 seconds.
  const waiting = c?.payment?.status === "pending";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const isCard = c?.methods.find((m) => m.code === method)?.type === "card";
      await call(`${id}/pay`, {
        method,
        ...form,
        ...(isCard ? { card } : {}),
        ...(c?.terms || c?.termsUrl ? { acceptTerms: agree } : {}),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  if (loadError && !c)
    return <Notice title="We can't open this payment" body={loadError} />;
  if (!c) return <Loading />;
  if (c.status === "expired")
    return (
      <Notice
        title="This payment link has expired"
        body={`Ask ${c.business} for a new link. You haven't been charged.`}
      />
    );

  const total = formatMoney(c.amount, c.currency);
  const failed =
    c.payment?.status === "failed" || c.payment?.status === "expired";
  // Two ways to pay: mobile money (pick a wallet) or card.
  const wallets = c.methods.filter((m) => m.type !== "card");
  const cards = c.methods.filter((m) => m.type === "card");
  const payByCard = cards.some((m) => m.code === method);
  const mobileOnly = !cards.length;
  const hasTerms = !!(c.terms || c.termsUrl);
  const addressOpen =
    showAddress || !!(form.address || form.city || form.country);

  // Under the chosen wallet for mobile money, in "Your details" for cards.
  const phoneInput = (
    <div className="relative">
      <Icon
        d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 15h2"
        className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-ink-400"
        strokeWidth={1.75}
      />
      <input
        id="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        value={form.phone}
        onChange={set("phone")}
        placeholder={methodInfo(method).samplePhone || "+252 61 234 5678"}
        className={`${INPUT} pl-11`}
      />
    </div>
  );

  // ImaraPay on top: the customer sees who handles the payment.
  const brandBar = (
    <div className="flex items-center justify-between">
      <Image
        src="/logo.png"
        alt="ImaraPay"
        width={784}
        height={172}
        priority
        className="h-6 w-auto"
        style={{ width: "auto" }}
      />
      <span className="flex items-center gap-1.5 text-xs font-medium text-ink-500">
        <Icon
          d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z"
          className="h-3.5 w-3.5 text-brand-600"
        />
        Secure checkout
      </span>
    </div>
  );

  return (
    <>
      <div
        className="min-h-screen bg-white lg:grid lg:grid-cols-2 print:hidden"
      >
        <header className="border-b border-ink-100 bg-white px-6 py-4 sm:px-10 lg:hidden">
          {brandBar}
        </header>
        <Summary c={c} total={total} />

        <main className="bg-white px-6 py-8 sm:px-10 lg:px-24 lg:pt-14">
          <div className="mx-auto w-full max-w-[520px] lg:mx-0">
            <div className="mb-12 hidden border-b border-ink-100 pb-5 lg:block">
              {brandBar}
            </div>
            {c.status === "paid" ? (
              <Paid c={c} total={total} />
            ) : waiting ? (
              <Waiting c={c} total={total} />
            ) : (
              <form onSubmit={pay}>
                <h1 className="text-2xl font-medium tracking-tight text-ink-900">
                  {mobileOnly
                    ? "Pay with mobile money"
                    : !wallets.length
                      ? "Pay with card"
                      : "Choose how to pay"}
                </h1>

                {failed ? (
                  <p
                    className="mt-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                    role="alert"
                  >
                    {failureText(c.payment!)} Please try again.
                  </p>
                ) : null}

                <fieldset className="mt-8">
                  <legend className="mb-3 text-base font-medium text-ink-900">
                    Payment method
                  </legend>

                  {/* 1. Mobile money or card: a switch, so it doesn't look like the wallet tiles below. */}
                  {wallets.length && cards.length ? (
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1">
                      {[
                        {
                          key: "mobile",
                          label: "Mobile money",
                          list: wallets,
                          icon: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 15h2",
                        },
                        {
                          key: "card",
                          label: "Card",
                          list: cards,
                          icon: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18M7 15h3",
                        },
                      ].map((o) => {
                        const on = (o.key === "card") === payByCard;
                        return (
                          <button
                            key={o.key}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              !on &&
                              setMethod(o.key === "card" ? o.list[0]!.code : "")
                            }
                            className={`flex h-12 items-center justify-center gap-2 rounded-lg text-[15px] font-medium transition-all focus:outline-none focus-visible:ring-3 focus-visible:ring-navy-600/25 ${on ? "bg-white text-navy-900 shadow-sm ring-1 ring-ink-900/5" : "text-ink-500 hover:text-ink-900"}`}
                          >
                            <Icon
                              d={o.icon}
                              className={`h-5 w-5 ${on ? "text-navy-900" : "text-ink-400"}`}
                              strokeWidth={1.75}
                            />
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {payByCard ? (
                    // 2a. Card: number, expiry and CVC in one box, then the phone for the receipt.
                    <div className={wallets.length ? "mt-6" : ""}>
                      <label
                        htmlFor="card"
                        className="mb-1.5 block text-sm font-medium text-ink-700"
                      >
                        Card information
                      </label>
                      <div className="overflow-hidden rounded-md border border-ink-200 shadow-xs focus-within:border-navy-600 focus-within:ring-3 focus-within:ring-navy-600/15">
                        <div className="relative">
                          <input
                            id="card"
                            inputMode="numeric"
                            autoComplete="cc-number"
                            required
                            value={card.number}
                            onChange={(e) =>
                              setCard((k) => ({
                                ...k,
                                number: cardNumber(e.target.value),
                              }))
                            }
                            placeholder="1234 1234 1234 1234"
                            className={`${CELL} pr-36`}
                          />
                          <CardBrands number={card.number} />
                        </div>
                        <div className="grid grid-cols-2 border-t border-ink-200">
                          <input
                            id="expiry"
                            aria-label="Expiry date"
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            required
                            value={card.expiry}
                            onChange={(e) =>
                              setCard((k) => ({
                                ...k,
                                expiry: cardExpiry(e.target.value),
                              }))
                            }
                            placeholder="MM / YY"
                            className={CELL}
                          />
                          <div className="relative border-l border-ink-200">
                            <input
                              id="cvc"
                              aria-label="Security code"
                              inputMode="numeric"
                              autoComplete="cc-csc"
                              required
                              value={card.cvc}
                              onChange={(e) =>
                                setCard((k) => ({
                                  ...k,
                                  cvc: e.target.value
                                    .replace(/\D/g, "")
                                    .slice(0, 4),
                                }))
                              }
                              placeholder="CVC"
                              className={`${CELL} pr-12`}
                            />
                            <Icon
                              d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18m-5 4h2"
                              className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-ink-400"
                              strokeWidth={1.75}
                            />
                          </div>
                        </div>
                      </div>
                      {c.mode === "test" ? (
                        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                          <span className="font-semibold">Test card:</span> 4242
                          4242 4242 4242, any future date, any CVC.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    // 2b. Mobile money: one row per wallet; the chosen one opens to ask for its number.
                    <div className={cards.length ? "mt-5" : ""}>
                      <p className="mb-2 text-sm font-medium text-ink-700">
                        Choose your wallet
                      </p>
                      <div className="space-y-2.5">
                        {wallets.map((m) => {
                          const on = method === m.code;
                          return (
                            <div
                              key={m.code}
                              className={`rounded-xl border transition ${on ? "border-navy-900 bg-navy-50/40 ring-1 ring-navy-900" : "border-ink-200 bg-white hover:border-ink-300"}`}
                            >
                              <label className="flex cursor-pointer items-center gap-3.5 rounded-xl px-4 py-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-navy-600/20">
                                <input
                                  type="radio"
                                  name="method"
                                  value={m.code}
                                  checked={on}
                                  onChange={() => setMethod(m.code)}
                                  className="sr-only"
                                />
                                <MethodMark m={m} />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[15px] font-medium text-ink-900">
                                    {m.name}
                                  </span>
                                  <span className="block text-xs text-ink-500">
                                    Approve with your PIN
                                  </span>
                                </span>
                                <span
                                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-navy-900 bg-navy-900" : "border-ink-300 bg-white"}`}
                                >
                                  {on ? (
                                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                  ) : null}
                                </span>
                              </label>
                              {on ? (
                                <div className="border-t border-navy-900/10 px-4 pt-3.5 pb-4">
                                  <Field id="phone" label={`${m.name} number`}>
                                    {phoneInput}
                                  </Field>
                                  <p className="mt-1.5 text-xs text-ink-500">
                                    We&apos;ll send a payment prompt to this
                                    number.
                                  </p>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </fieldset>

                {/* 3. Who is paying. The address is optional, so it stays folded away. */}
                <h2 className="mt-8 text-base font-medium text-ink-900">
                  Your details
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className={payByCard ? "sm:col-span-2" : ""}>
                    <Field id="name" label="Full name">
                      <input
                        id="name"
                        autoComplete="name"
                        required
                        value={form.name}
                        onChange={set("name")}
                        placeholder="First and last name"
                        className={INPUT}
                      />
                    </Field>
                  </div>
                  {/* With a card the phone is just a contact detail; with mobile money it's under the wallet. */}
                  {payByCard ? (
                    <Field id="phone" label="Phone number">
                      {phoneInput}
                    </Field>
                  ) : null}
                  <Field id="email" label="Email" optional>
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={set("email")}
                      placeholder="you@example.com"
                      className={INPUT}
                    />
                  </Field>
                </div>

                {addressOpen ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Field id="address" label="Street address" optional>
                        <input
                          id="address"
                          autoComplete="street-address"
                          value={form.address}
                          onChange={set("address")}
                          placeholder="12 Market Street"
                          className={INPUT}
                        />
                      </Field>
                    </div>
                    <Field id="city" label="City" optional>
                      <input
                        id="city"
                        autoComplete="address-level2"
                        value={form.city}
                        onChange={set("city")}
                        placeholder="Mogadishu"
                        className={INPUT}
                      />
                    </Field>
                    <Field id="country" label="Country" optional>
                      <input
                        id="country"
                        autoComplete="country-name"
                        value={form.country}
                        onChange={set("country")}
                        placeholder="Somalia"
                        className={INPUT}
                      />
                    </Field>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddress(true)}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 hover:text-navy-900"
                  >
                    <Icon d="M12 5v14M5 12h14" className="h-4 w-4" />
                    Add billing address
                  </button>
                )}

                {/* 4. Terms: the text sits on the left with the order; the "I agree" stays here, next to Pay. */}
                {hasTerms ? (
                  <label className="mt-8 flex cursor-pointer items-start gap-3 rounded-lg border border-ink-200 bg-ink-50/60 px-4 py-3.5 text-sm leading-5 text-ink-700 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-navy-600/20">
                    <input
                      type="checkbox"
                      checked={agree}
                      onChange={(e) => setAgree(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-navy-900"
                    />
                    <span>
                      I agree to {c.business}&apos;s{" "}
                      {c.termsUrl ? (
                        <a
                          href={c.termsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-navy-700 underline underline-offset-2 hover:text-navy-900"
                        >
                          terms and conditions
                        </a>
                      ) : (
                        "terms"
                      )}
                      .
                    </span>
                  </label>
                ) : null}

                {error ? (
                  <p className="mt-4 text-sm text-red-700" role="alert">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={sending || !method || (hasTerms && !agree)}
                  className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-navy-900 text-base font-medium text-white hover:bg-navy-800 focus:outline-none focus-visible:ring-3 focus-visible:ring-navy-600/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sending ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <Icon
                      d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z"
                      className="h-4 w-4 opacity-80"
                    />
                  )}
                  {sending
                    ? payByCard
                      ? "Processing…"
                      : "Sending prompt…"
                    : !method
                      ? "Choose your wallet to pay"
                      : hasTerms && !agree
                        ? "Agree to the terms to pay"
                        : `Pay ${total}`}
                </button>

                <p className="mt-4 text-center text-[13px] leading-5 text-ink-500">
                  <Icon
                    d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4"
                    className="mr-1.5 inline h-4 w-4 align-[-3px] text-brand-600"
                  />
                  {payByCard
                    ? "Your card number is sent securely and never stored."
                    : `Approve with your PIN on your phone. ${c.business} never sees it.`}
                </p>
              </form>
            )}

            {/* The summary's footer, for phones (it sits in the summary on a computer). */}
            <div className="mt-14 flex items-center justify-center gap-4 border-t border-ink-100 pt-6 text-xs text-ink-400 lg:hidden">
              <span className="flex items-center gap-1.5">
                Powered by
                <Image
                  src="/logo.png"
                  alt="ImaraPay"
                  width={784}
                  height={172}
                  className="h-3.5 w-auto"
                  style={{ width: "auto" }}
                />
              </span>
              <span className="h-4 border-l border-ink-200" />
              <a
                href="https://getimarapay.com/legal/terms"
                className="hover:text-ink-700"
              >
                Terms
              </a>
              <a
                href="https://getimarapay.com/legal/privacy"
                className="hover:text-ink-700"
              >
                Privacy
              </a>
            </div>
          </div>
        </main>
      </div>
      {c.status === "paid" && c.payment ? (
        <Receipt c={c} p={c.payment} total={total} />
      ) : null}
    </>
  );
}

/** Left on a computer, on top on a phone: who's being paid, for what, and how much. */
function Summary({ c, total }: { c: Checkout; total: string }) {
  const paid = c.status === "paid";
  const name = c.product?.name || c.description || `Payment to ${c.business}`;
  // With a product name, the short description (e.g. "Order #1042") moves under it.
  const qty = c.product?.quantity ?? 1;
  const details =
    c.product?.description || (c.product?.name ? c.description : null);

  return (
    // On a computer it stays put while the form on the right scrolls.
    <aside className="border-b border-brand-100 bg-brand-50 px-6 py-8 text-ink-900 sm:px-10 lg:sticky lg:border-r lg:border-b-0 lg:top-0 lg:flex lg:h-screen lg:justify-end lg:self-start lg:overflow-y-auto lg:px-24 lg:pt-28 lg:pb-12">
      <div className="flex w-full max-w-[400px] flex-col">
        <div className="flex items-center gap-3">
          {c.cancelUrl && c.status === "open" ? (
            <a
              href={c.cancelUrl}
              className="-ml-1 text-ink-400 hover:text-ink-900"
              aria-label={`Back to ${c.business}`}
            >
              <Icon d="M19 12H5m6-6-6 6 6 6" className="h-5 w-5" />
            </a>
          ) : null}
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-sm">
            {initials(c.business)}
          </span>
          <span className="truncate text-[15px] font-medium">{c.business}</span>
          {c.mode === "test" ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 uppercase ring-1 ring-amber-200">
              Test mode
            </span>
          ) : null}
        </div>

        <p className="mt-10 text-sm font-medium tracking-wide text-brand-700 uppercase">
          {paid ? `Paid to ${c.business}` : `Pay ${c.business}`}
        </p>
        <p className="mt-2 text-4xl font-semibold tracking-tight text-ink-900 tabular-nums sm:text-[3.25rem] sm:leading-none">
          {total}
        </p>

        {/* What's being bought. Once paid, the receipt on the right lists the item. */}
        <div className={`mt-8 sm:mt-10 ${paid ? "hidden" : ""}`}>
          <div className="flex items-start gap-4 text-sm">
            <ProductImage src={c.product?.image} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-ink-900">{name}</p>
              {qty > 1 ? (
                <p className="mt-0.5 text-ink-900 tabular-nums">
                  Qty {qty} × {formatMoney(c.amount / qty, c.currency)}
                </p>
              ) : null}
              {details ? (
                <p className="mt-1 line-clamp-3 leading-5 text-ink-900">
                  {details}
                </p>
              ) : null}
            </div>
            <p className="hidden font-semibold text-ink-900 tabular-nums sm:block">{total}</p>
          </div>

          <div className="mt-5 hidden justify-between border-t border-ink-900/10 pt-5 text-base font-semibold text-ink-900 sm:flex">
            <span>{paid ? "Total paid" : "Total due"}</span>
            <span className="tabular-nums">{total}</span>
          </div>
        </div>

        {/* The business's own terms, e.g. "Non-refundable". The customer ticks "I agree" next to Pay. */}
        {c.terms ? (
          <div className="mt-8 border-t border-ink-900/10 pt-6">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-900 uppercase">
              <Icon
                d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 0v5h5M9 13h6m-6 4h4"
                className="h-4 w-4"
              />
              Terms from {c.business}
            </p>
            <p className="mt-2 max-h-40 overflow-y-auto text-sm leading-6 whitespace-pre-line text-ink-900">
              {c.terms}
            </p>
            {c.termsUrl ? (
              <a
                href={c.termsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
              >
                Read the full terms and conditions
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto hidden items-center gap-4 pt-20 text-xs text-ink-500 lg:flex">
          <span className="flex items-center gap-1.5">
            Powered by
            <Image
              src="/logo.png"
              alt="ImaraPay"
              width={784}
              height={172}
              className="h-3.5 w-auto"
              style={{ width: "auto" }}
            />
          </span>
          <span className="h-4 border-l border-brand-200" />
          <a
            href="https://getimarapay.com/legal/terms"
            className="hover:text-ink-900"
          >
            Terms
          </a>
          <a
            href="https://getimarapay.com/legal/privacy"
            className="hover:text-ink-900"
          >
            Privacy
          </a>
        </div>
      </div>
    </aside>
  );
}

/** The product photo from the business's own site; a bag icon if there's none or it won't load. */
function ProductImage({ src }: { src?: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-100 text-brand-700">
      {src && !broken ? (
        // A plain <img>: the image can come from any site, so Next's optimizer isn't used for it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <Icon
          d="M6 7h12l-1 13H7L6 7Zm3 0V6a3 3 0 0 1 6 0v1"
          className="h-6 w-6"
          strokeWidth={1.75}
        />
      )}
    </span>
  );
}

function Waiting({ c, total }: { c: Checkout; total: string }) {
  const p = c.payment!;
  const left = useCountdown(p.expiresAt);
  const wallet = methodInfo(p.method).label;

  if (p.card)
    return (
      <div role="status">
        <h1 className="text-2xl font-medium tracking-tight text-ink-900">
          Confirming your payment
        </h1>
        <p className="mt-3 text-[15px] leading-6 text-ink-600">
          We&apos;re checking your {p.card.brand} card ending in{" "}
          <span className="font-medium text-ink-900">{p.card.last4}</span> with
          your bank. This takes a few seconds.
        </p>
        <div className="mt-8 flex items-center gap-3 rounded-md border border-ink-200 px-4 py-3.5 text-[15px] text-ink-900">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-navy-900" />
          Confirming {total} with your bank…
        </div>
        <p className="mt-5 text-[13px] text-ink-500">Keep this page open.</p>
      </div>
    );

  return (
    <div role="status">
      <h1 className="text-2xl font-medium tracking-tight text-ink-900">
        Approve on your phone
      </h1>
      <p className="mt-3 text-[15px] leading-6 text-ink-600">
        We sent a {wallet} prompt
        {p.phone ? (
          <>
            {" "}
            to{" "}
            <span className="font-medium whitespace-nowrap text-ink-900">
              {p.phone}
            </span>
          </>
        ) : null}
        . Enter your PIN to pay {total}.
      </p>

      <ol className="mt-8 divide-y divide-ink-200 rounded-md border border-ink-200 text-[15px]">
        <li className="flex items-center gap-3 px-4 py-3.5 text-ink-900">
          <Icon
            d="m5 12 4 4 10-10"
            className="h-4 w-4 text-brand-600"
            strokeWidth={3}
          />
          Prompt sent
        </li>
        <li className="flex items-center gap-3 px-4 py-3.5 text-ink-900">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-navy-900" />
          Waiting for your PIN
        </li>
        <li className="flex items-center gap-3 px-4 py-3.5 text-ink-400">
          <span className="h-4 w-4 rounded-full border-2 border-ink-200" />
          Payment confirmed
        </li>
      </ol>

      <p className="mt-5 text-[13px] text-ink-500">
        {left > 0 ? (
          <>
            The prompt expires in{" "}
            <span className="font-medium text-ink-700 tabular-nums">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </span>
            . Keep this page open.
          </>
        ) : (
          "Checking with your wallet…"
        )}
      </p>
    </div>
  );
}

function Paid({ c, total }: { c: Checkout; total: string }) {
  const p = c.payment;

  // The receipt is a print-only layout below; the customer saves it as a PDF.
  const download = () => {
    const title = document.title;
    document.title = `Receipt ${receiptNumber(p!.id)} - ${c.business}`;
    window.addEventListener("afterprint", () => (document.title = title), {
      once: true,
    });
    window.print();
  };

  const qty = c.product?.quantity ?? 1;
  const item = c.product?.name || c.description || `Payment to ${c.business}`;
  const when = slipDate(p?.succeededAt ?? null);
  const method = p
    ? p.card
      ? `${p.card.brand} •••• ${p.card.last4}`
      : methodInfo(p.method).label
    : "";

  return (
    <div className="mx-auto w-full max-w-[340px]">
      {p ? (
        <article className="drop-shadow-[0_12px_28px_rgba(28,34,51,0.14)]">
          <PaperEdge edge="top" />
          <div className="bg-white px-6 pt-6 pb-6 text-[13px] leading-5 text-ink-900">
            <Image
              src="/logo.png"
              alt="ImaraPay"
              width={784}
              height={172}
              className="mx-auto h-6 w-auto"
              style={{ width: "auto" }}
            />
            <div className="mx-auto mt-4 h-0.5 w-10 rounded-full bg-brand-500" />
            <h1 className="mt-4 text-center text-base font-semibold text-navy-900">
              {c.business}
            </h1>
            <p className="mt-1 text-center font-medium text-brand-700">Paid</p>
            <p className="mt-2 text-center text-ink-500">
              Receipt {receiptNumber(p.id)}
            </p>
            <p className="text-center text-ink-500">{when}</p>
            {c.mode === "test" ? (
              <p className="mt-2 text-center text-xs text-ink-500">
                Test payment. No money was taken.
              </p>
            ) : null}

            <Cut />

            <div className="flex text-xs font-medium text-ink-500">
              <span className="w-8">Qty</span>
              <span className="flex-1">Item</span>
              <span>Amount</span>
            </div>
            <div className="mt-2 flex gap-2">
              <span className="w-8 tabular-nums">{qty}</span>
              <span className="min-w-0 flex-1 break-words">{item}</span>
              <span className="font-medium tabular-nums">{total}</span>
            </div>

            <Cut />

            <SlipRow label="Paid with" value={method} />
            {p.phone ? <SlipRow label="Mobile" value={p.phone} /> : null}
            {c.billing?.name ? (
              <SlipRow label="Billed to" value={c.billing.name} />
            ) : null}

            <Cut />

            <div className="flex items-baseline justify-between text-base font-semibold text-brand-700">
              <span>Total</span>
              <span className="tabular-nums">{total}</span>
            </div>

            <Cut />

            <p className="text-center font-medium text-navy-900">Thank you</p>
            <ReceiptBars seed={p.id} />
            <p className="mt-3 text-center text-xs text-ink-400">
              getimarapay.com
            </p>
          </div>
          <PaperEdge edge="bottom" />
        </article>
      ) : (
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-ink-900">
            Payment successful
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-ink-600">
            Thanks for your payment. {c.business} has received {total}.
          </p>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {p ? (
          <button
            type="button"
            onClick={download}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-md border border-ink-200 bg-white text-base font-medium text-ink-900 shadow-xs hover:bg-ink-50 focus:outline-none focus-visible:ring-3 focus-visible:ring-navy-600/20"
          >
            <Icon
              d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"
              className="h-5 w-5 text-ink-500"
            />
            Download receipt
          </button>
        ) : null}
        {c.successUrl ? (
          <a
            href={c.successUrl}
            className="flex h-12 w-full items-center justify-center rounded-md bg-navy-900 text-base font-medium text-white hover:bg-navy-800"
          >
            Return to {c.business}
          </a>
        ) : null}
      </div>
      {p || c.successUrl ? null : (
        <p className="mt-6 text-sm text-ink-500">You can close this page.</p>
      )}
    </div>
  );
}

/** Serrated edge of the paper slip. The gaps show the page behind it. */
function PaperEdge({ edge }: { edge: "top" | "bottom" }) {
  const id = edge === "top" ? "receipt-edge-top" : "receipt-edge-bottom";
  const points = edge === "top" ? "0,10 7,0 14,10" : "0,0 7,10 14,0";
  return (
    <svg className="block h-2.5 w-full" height="10" aria-hidden="true">
      <defs>
        <pattern
          id={id}
          width="14"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <polygon points={points} fill="#fff" />
        </pattern>
      </defs>
      <rect width="100%" height="10" fill={`url(#${id})`} />
    </svg>
  );
}

function Cut() {
  return <div className="my-3.5 border-t border-dashed border-brand-600/50" />;
}

function SlipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-1.5 flex items-baseline justify-between gap-4 first:mt-0">
      <span className="shrink-0 text-ink-500">{label}</span>
      <span className="text-right font-medium break-words">{value}</span>
    </div>
  );
}

/** Bars drawn from the payment id, with one green stripe like a till receipt. */
function ReceiptBars({ seed }: { seed: string }) {
  let x = 2166136261;
  for (const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  const bars: { width: number; ink: boolean; accent: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    x = Math.imul(x, 1664525) + 1013904223;
    const n = x >>> 0;
    bars.push({ width: 1 + (n % 3), ink: n % 4 !== 0 || i === 20, accent: i === 20 });
  }
  return (
    <div
      className="mx-auto mt-4 flex h-11 w-44 items-stretch justify-center gap-px"
      aria-hidden="true"
    >
      {bars.map((bar, i) => (
        <span
          key={i}
          className={
            bar.accent ? "bg-brand-500" : bar.ink ? "bg-navy-900" : "bg-transparent"
          }
          style={{ width: bar.width }}
        />
      ))}
    </div>
  );
}

function slipDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date}, ${time}`;
}

/** Hidden on screen; this is what prints (or saves as PDF) when the customer taps Download receipt. */
function Receipt({ c, p, total }: { c: Checkout; p: Payment; total: string }) {
  const qty = c.product?.quantity ?? 1;
  const item = c.product?.name || c.description || `Payment to ${c.business}`;
  const detail =
    c.product?.description || (c.product?.name ? c.description : null);
  const number = receiptNumber(p.id);
  const when = p.succeededAt
    ? new Date(p.succeededAt).toLocaleString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
  const address = c.billing
    ? [c.billing.address, c.billing.city, c.billing.country]
        .filter(Boolean)
        .join(", ")
    : "";

  return (
    <div className="hidden text-[13px] leading-5 text-ink-800 print:flex print:min-h-[261mm] print:flex-col">
      <style>
        {
          "@page { size: A4; margin: 18mm; } @media print { html, body { background: #fff !important; } }"
        }
      </style>

      <header className="flex items-start justify-between gap-8">
        <div>
          <h1 className="text-[22px] leading-7 font-medium text-ink-900">
            {c.business}
          </h1>
          <p className="mt-1 text-ink-500">Payment receipt</p>
        </div>
        <Image
          src="/logo.png"
          alt="ImaraPay"
          width={784}
          height={172}
          className="h-7 w-auto"
          style={{ width: "auto" }}
        />
      </header>

      <dl className="mt-8 grid grid-cols-2 gap-x-16 gap-y-4 border-t border-ink-900 pt-4">
        <div>
          <dt className="text-ink-500">Receipt number</dt>
          <dd className="text-ink-900">{number}</dd>
        </div>
        <div>
          <dt className="text-ink-500">Date</dt>
          <dd className="text-ink-900">{when}</dd>
        </div>
        <div>
          <dt className="text-ink-500">Paid with</dt>
          <dd className="text-ink-900">{paidWith(p)}</dd>
        </div>
        <div>
          <dt className="text-ink-500">Reference</dt>
          <dd className="font-mono text-[12px] break-all text-ink-900">
            {p.id}
          </dd>
        </div>
      </dl>

      {c.mode === "test" ? (
        <p className="mt-4 text-ink-500">
          Test payment. No money was taken.
        </p>
      ) : null}

      <table className="mt-10 w-full">
        <thead>
          <tr className="border-b border-ink-300 text-left text-ink-500">
            <th className="py-2 font-normal">Description</th>
            <th className="py-2 text-right font-normal">Qty</th>
            <th className="py-2 text-right font-normal">Price</th>
            <th className="py-2 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-ink-200 text-ink-900">
            <td className="py-3 pr-6">
              {item}
              {detail ? (
                <span className="mt-0.5 block text-ink-500">{detail}</span>
              ) : null}
            </td>
            <td className="py-3 text-right tabular-nums">{qty}</td>
            <td className="py-3 text-right tabular-nums">
              {formatMoney(c.amount / qty, c.currency)}
            </td>
            <td className="py-3 text-right tabular-nums">{total}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="pt-3 text-right text-ink-900">
              Amount paid
            </td>
            <td className="pt-3 text-right text-[15px] font-medium text-ink-900 tabular-nums">
              {total}
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-10">
        <p className="text-ink-500">Bill to</p>
        {c.billing ? (
          <div className="mt-1 text-ink-900">
            <p>{c.billing.name}</p>
            {c.billing.email ? (
              <p className="break-words">{c.billing.email}</p>
            ) : null}
            {p.phone ? <p>{p.phone}</p> : null}
            {address ? <p>{address}</p> : null}
          </div>
        ) : (
          <p className="mt-1 text-ink-900">{p.phone ?? "—"}</p>
        )}
      </div>

      {c.terms ? (
        <p className="mt-8 text-[12px] leading-5 whitespace-pre-line text-ink-500">
          {c.terms}
        </p>
      ) : null}

      <footer className="mt-auto border-t border-ink-200 pt-3 text-[12px] leading-5 text-ink-500">
        <p>Questions about this payment? Contact {c.business}.</p>
        <p>Processed by ImaraPay.</p>
      </footer>
    </div>
  );
}

/** Seconds until a time, updated every second. */
function useCountdown(until: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
}

/** A wallet's logo in a same-size box on its row, or its initials when it has none. */
function MethodMark({ m }: { m: Method }) {
  return (
    <span className="grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-ink-200 bg-white p-1">
      {m.logo ? (
        <Image
          src={m.logo}
          alt=""
          width={112}
          height={80}
          className="max-h-full w-full object-contain"
        />
      ) : (
        <span className="text-xs font-semibold text-navy-900">
          {initials(m.name)}
        </span>
      )}
    </span>
  );
}

function Loading() {
  return (
    <div
      className="grid min-h-screen place-items-center bg-white"
      role="status"
      aria-label="Loading"
    >
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-ink-200 border-t-navy-900" />
    </div>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-white px-6">
      <div className="w-full max-w-[400px] text-center">
        <h1 className="text-xl font-medium text-ink-900">{title}</h1>
        <p className="mt-2 text-[15px] leading-6 text-ink-600">{body}</p>
        <p className="mt-10 flex items-center justify-center gap-1.5 text-xs text-ink-400">
          Powered by
          <Image
            src="/logo.png"
            alt="ImaraPay"
            width={784}
            height={172}
            className="h-3.5 w-auto"
            style={{ width: "auto" }}
          />
        </p>
      </div>
    </div>
  );
}

/** Visa, Mastercard and Amex marks: on the Card option, and in the card number box. */
const MARKS = {
  visa: (
    <span
      key="visa"
      className="grid h-6 w-9 place-items-center rounded border border-ink-200 bg-white text-[10px] font-extrabold tracking-tight text-[#1a1f71] italic"
    >
      VISA
    </span>
  ),
  mastercard: (
    <svg
      key="mastercard"
      viewBox="0 0 36 24"
      className="h-6 w-9 rounded border border-ink-200 bg-white"
      aria-hidden="true"
    >
      <circle cx="14.5" cy="12" r="6" fill="#eb001b" />
      <circle cx="21.5" cy="12" r="6" fill="#f79e1b" fillOpacity="0.9" />
    </svg>
  ),
  amex: (
    <span
      key="amex"
      className="grid h-6 w-9 place-items-center rounded bg-[#2e77bc] text-[8px] font-bold tracking-tight text-white"
    >
      AMEX
    </span>
  ),
};

/** In the card number box: all three marks, then only the matching one once the number shows it. */
function CardBrands({ number }: { number: string }) {
  const n = number.replace(/\D/g, "");
  const brand = /^4/.test(n)
    ? "visa"
    : /^(5[1-5]|2[2-7])/.test(n)
      ? "mastercard"
      : /^3[47]/.test(n)
        ? "amex"
        : null;
  return (
    <span
      className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1"
      aria-hidden="true"
    >
      {brand ? MARKS[brand] : Object.values(MARKS)}
    </span>
  );
}

function Field({
  id,
  label,
  optional,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink-700"
      >
        {label}
        {optional ? (
          <span className="text-xs font-normal text-ink-400">Optional</span>
        ) : null}
      </label>
      {children}
    </div>
  );
}

function Icon({
  d,
  className = "h-4 w-4",
  strokeWidth = 2,
}: {
  d: string;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
