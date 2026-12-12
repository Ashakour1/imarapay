import Image from "next/image";

// Customers pay by card, mobile money or bank → ImaraPay → the business receives it all in one balance.

const payments = [
  { method: "Card", detail: "Visa ending 4242", logos: ["/logos/visa.svg", "/logos/Mastercard.svg"] },
  { method: "Mobile money", detail: "EVC Plus", logos: ["/logos/evcplus.webp"] },
  { method: "Bank transfer", detail: "Equity Bank", logos: ["/logos/equitybank.png"] },
];

/** A short vertical line with a dash flowing down it: the money moving on. */
const Line = () => (
  <svg viewBox="0 0 2 40" preserveAspectRatio="none" className="mx-auto block h-10 w-0.5" aria-hidden="true">
    <path d="M1 0V40" stroke="#b6ecce" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    <path d="M1 0V40" stroke="#14a858" strokeWidth="2" vectorEffect="non-scaling-stroke" className="flow-line" />
  </svg>
);

/** How a payment gateway works: customers pay any way they like, ImaraPay collects it, the business receives it in one balance. */
export function HeroFlow() {
  return (
    <figure
      className="mx-auto w-full max-w-[460px]"
      aria-label="Customers pay by card, mobile money or bank transfer. ImaraPay collects the payments and your business receives them in one balance, sent to its bank or mobile wallet."
    >
      {/* Customers */}
      <div className="rounded-2xl border border-ink-100 bg-white p-2">
        <p className="px-3 pt-2 pb-3 text-sm font-semibold text-ink-900">Your customers pay</p>
        <ul className="grid gap-1">
          {payments.map((p) => (
            <li key={p.method} className="flex items-center gap-4 rounded-xl px-3 py-3 hover:bg-ink-50">
              <span className="flex h-12 w-[72px] shrink-0 items-center justify-center gap-1 overflow-hidden rounded-lg bg-white ring-1 ring-ink-100">
                {p.logos.map((src) => (
                  <Image key={src} src={src} alt="" width={64} height={32} className="w-auto object-contain" style={{ width: "auto", height: p.logos.length > 1 ? "0.85rem" : "2.25rem" }} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink-900">{p.method}</span>
                <span className="block truncate text-sm text-ink-500">{p.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <Line />

      {/* Gateway */}
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-4">
        <Image src="/logo.png" alt="ImaraPay" width={784} height={172} className="w-auto" style={{ width: "auto", height: "1.6rem" }} />
        <span className="text-right text-sm text-ink-600">Collects every payment</span>
      </div>

      <Line />

      {/* Business */}
      <div className="rounded-2xl bg-brand-700 px-5 py-5 text-white">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-brand-100">You receive</p>
            <p className="mt-1 text-[2.25rem] leading-none font-semibold tracking-tight">One balance</p>
          </div>
          <p className="text-right text-sm leading-5 text-brand-100">
            Every card,
            <br />
            wallet and bank
          </p>
        </div>
        <p className="mt-4 border-t border-white/15 pt-3 text-sm text-brand-100">Sent to your bank or mobile wallet</p>
      </div>
    </figure>
  );
}
