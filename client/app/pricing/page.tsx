import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon } from "@/components/icons";
import { CtaBand } from "@/components/cta";
import { Button, Container, PageHero } from "@/components/ui";
import { FeeCalculator } from "@/components/fee-calculator";
import { SIGN_UP_URL } from "@/lib/links";

export const metadata: Metadata = { title: "Pricing" };

const plans = [
  {
    name: "Starter",
    summary: "Perfect for new businesses and side projects.",
    price: "Pay as you grow",
    popular: false,
    rates: [
      ["Mobile money", "1.5%"],
      ["Local cards", "2.9% + 30 KES"],
      ["International cards", "3.8% + 30 KES"],
    ],
    features: ["Hosted checkout & payment links", "Mobile money + cards", "Email support", "Sandbox & full API access"],
  },
  {
    name: "Growth",
    summary: "For scaling teams who need better rates and features.",
    price: "Custom volume rates",
    popular: true,
    rates: [
      ["Mobile money", "from 1.0%"],
      ["Local cards", "from 2.4%"],
      ["International cards", "from 3.4%"],
    ],
    features: ["Everything in Starter", "Subscriptions & advanced billing", "Multi-currency wallets", "Priority chat support", "Custom fraud rules"],
  },
  {
    name: "Enterprise",
    summary: "For high-volume merchants and platform businesses.",
    price: "Negotiated",
    popular: false,
    rates: [
      ["Mobile money", "Custom"],
      ["Cards", "Interchange++"],
      ["Cross-border", "Custom FX"],
    ],
    features: ["Everything in Growth", "Dedicated routing & SLA", "Onboarding & solution architect", "Custom contracts & DPA", "24/7 phone support"],
  },
];

const rows = [
  ["Hosted checkout", true, true, true],
  ["Payment links", true, true, true],
  ["Subscriptions", false, true, true],
  ["Multi-currency wallets", false, true, true],
  ["Custom fraud rules", false, true, true],
  ["Dedicated SLA", false, false, true],
  ["Phone support", false, false, true],
] as const;

const faqs = [
  ["Are there setup fees or monthly minimums?", "No. ImaraPay only charges per successful transaction. You can sign up, integrate, and only pay once you start collecting."],
  ["When do I get settled?", "Same-day settlement to your bank or mobile money wallet for mobile money transactions. T+1 for most card transactions."],
  ["Do rates drop as volume grows?", "Yes. Once your monthly volume reaches a threshold, our team will reach out — or you can talk to sales any time."],
  ["What do refunds and chargebacks cost?", "Refunds are free. Card chargebacks are charged at cost (15 USD) and only when the dispute is finalised against you."],
];

function Mark({ on }: { on: boolean }) {
  return on ? <CheckIcon className="mx-auto h-5 w-5 text-brand-600" /> : <span className="text-ink-300">—</span>;
}

export default function PricingPage() {
  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title="Pricing that scales with you, not against you."
        description="Pay only when you get paid. No setup fees, no monthly minimums, and volume-based discounts as you grow."
      />
      <section className="pb-20 sm:pb-24">
        <Container>
          <div className="grid items-stretch gap-6 lg:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan.name} className={`relative flex flex-col rounded-2xl border bg-white p-7 ${plan.popular ? "border-brand-300 shadow-xl shadow-brand-900/10 ring-1 ring-brand-200" : "border-ink-100 shadow-sm shadow-ink-900/[0.03]"}`}>
                {plan.popular ? (
                  <span className="absolute -top-3 left-7 rounded-full bg-brand-600 px-3 py-1 text-[11px] font-semibold tracking-wider text-white uppercase">Most popular</span>
                ) : null}
                <h3 className="text-xl font-semibold tracking-tight text-ink-900">{plan.name}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{plan.summary}</p>
                <p className="mt-6 text-2xl font-semibold tracking-tight text-ink-900">{plan.price}</p>
                <dl className="mt-6 divide-y divide-ink-100 border-y border-ink-100">
                  {plan.rates.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between py-3 text-sm">
                      <dt className="text-ink-600">{label}</dt>
                      <dd className="font-semibold text-ink-900">{value}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-3 text-sm text-ink-700">
                      <CheckIcon className="mt-0.5 h-5 w-5 flex-none text-brand-600" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-8">
                  <Button href={plan.name === "Enterprise" ? "/contact" : SIGN_UP_URL} variant={plan.popular ? "primary" : "secondary"} className="w-full">
                    {plan.name === "Enterprise" ? "Talk to sales" : "Get started"}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>
      <section id="calculator" className="scroll-mt-20 pb-20 sm:pb-24">
        <Container>
          <h2 className="mb-2 text-2xl font-semibold tracking-tight text-ink-900">Fee calculator</h2>
          <p className="mb-8 text-ink-600">Live standard rates for each payment method.</p>
          <FeeCalculator />
        </Container>
      </section>
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">What you get on every plan.</h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-ink-100 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-ink-500">
                  <th className="px-5 py-4 font-medium">Compare</th>
                  <th className="px-5 py-4 font-medium">Starter</th>
                  <th className="px-5 py-4 font-medium">Growth</th>
                  <th className="px-5 py-4 font-medium">Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row[0]} className="border-b border-ink-100 last:border-0">
                    <td className="px-5 py-4 font-medium text-ink-900">{row[0]}</td>
                    <td className="px-5 py-4 text-center"><Mark on={row[1]} /></td>
                    <td className="px-5 py-4 text-center"><Mark on={row[2]} /></td>
                    <td className="px-5 py-4 text-center"><Mark on={row[3]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Container>
      </section>
      <section className="py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">Pricing questions, answered.</h2>
          <div className="mt-10 divide-y divide-ink-100 rounded-2xl border border-ink-100 bg-white">
            {faqs.map(([question, answer]) => (
              <details key={question} className="group px-6 py-5">
                <summary className="cursor-pointer list-none font-semibold text-ink-900">{question}</summary>
                <p className="mt-3 text-sm leading-6 text-ink-600">{answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-sm text-ink-600">
            Need a custom schedule? <Link href="/contact" className="font-semibold text-brand-700 hover:text-brand-800">Talk to sales</Link>.
          </p>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
