import type { Metadata } from "next";
import { CheckIcon } from "@/components/icons";
import { CtaBand } from "@/components/cta";
import { Container, FeatureCard, PageHero } from "@/components/ui";

export const metadata: Metadata = { title: "Solutions" };

const pillars = [
  {
    title: "Mobile money",
    body: "Native, real-time integrations with the telcos that power East African commerce.",
    items: [
      "M-Pesa (Kenya, Tanzania), MTN MoMo, Airtel Money, Tigo Pesa, EVC Plus (Somalia)",
      "STK push, USSD, and merchant-initiated payments",
      "Reversal, refund, and reconciliation APIs",
    ],
  },
  {
    title: "Global payments",
    body: "Accept cards and international transfers — settled in your local currency.",
    items: [
      "Visa, Mastercard, Amex, regional schemes",
      "3-D Secure 2, tokenisation, network tokens",
      "International transfers and FX in 20+ currencies",
    ],
  },
  {
    title: "APIs & SDKs",
    body: "A single REST API, hosted checkout, and SDKs for the languages your team uses.",
    items: [
      "Hosted checkout, drop-in widgets, and headless API",
      "SDKs for Node, Python, PHP, Go, Java, .NET, Flutter",
      "Real-time webhooks and idempotency for every endpoint",
    ],
  },
  {
    title: "Business tools",
    body: "Dashboards, payouts, invoicing — everything operations and finance teams need.",
    items: [
      "Multi-currency wallets and instant payouts",
      "Invoicing, subscriptions, and payment links",
      "Role-based access, audit logs, and team controls",
    ],
  },
];

const products = [
  ["Hosted Checkout", "A polished, conversion-tuned checkout you can drop in with one line of code."],
  ["Payment Links", "Share a link on WhatsApp, SMS or email and get paid — no website required."],
  ["Subscriptions", "Recurring billing on cards and mobile money, with retries and dunning built-in."],
  ["Payouts", "Send money to bank accounts, mobile wallets and cards, in bulk or one-by-one."],
  ["Analytics", "Real-time dashboards with cohort, channel, and country-level breakdowns."],
  ["Risk & Fraud", "ML-driven scoring with rules you control. Catch fraud without losing good customers."],
];

export default function SolutionsPage() {
  return (
    <>
      <PageHero
        eyebrow="Solutions"
        title="One platform for every way East Africa pays."
        description="Mobile money, cards, bank transfers, and global rails — wired into a single API so your team can ship faster and your customers always have a way to pay."
      />
      <section className="py-20 sm:py-24">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Core pillars</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Built around how money actually moves.</h2>
            <p className="mt-5 text-lg leading-8 text-ink-600">Each pillar works on its own, and works better together. Start with what you need today.</p>
          </div>
          <div className="mt-16 grid gap-6 lg:grid-cols-2">
            {pillars.map((pillar) => (
              <article key={pillar.title} className="rounded-2xl border border-ink-100 bg-white p-7 shadow-sm shadow-ink-900/[0.03]">
                <h3 className="text-xl font-semibold tracking-tight text-ink-900">{pillar.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{pillar.body}</p>
                <ul className="mt-5 space-y-3">
                  {pillar.items.map((item) => (
                    <li key={item} className="flex gap-3 text-sm text-ink-700">
                      <CheckIcon className="mt-0.5 h-5 w-5 flex-none text-brand-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </Container>
      </section>
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Products</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Pick the building blocks you need.</h2>
            <p className="mt-5 text-lg leading-8 text-ink-600">Mix and match across our product suite. All products share the same dashboard, ledger, and developer experience.</p>
          </div>
          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map(([title, body], index) => (
              <FeatureCard key={title} title={title} icon={<span className="font-mono text-xs font-semibold">{String(index + 1).padStart(2, "0")}</span>}>
                {body}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
