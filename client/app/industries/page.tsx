import type { Metadata } from "next";
import { CheckIcon } from "@/components/icons";
import { CtaBand } from "@/components/cta";
import { Container, PageHero } from "@/components/ui";

export const metadata: Metadata = { title: "Industries" };

const industries = [
  {
    title: "E-commerce",
    body: "Convert every shopper, no matter how they want to pay.",
    items: ["Hosted checkout that converts on slow networks", "Mobile money and cards in one flow", "Refunds, disputes, and recovery automated"],
  },
  {
    title: "SMEs",
    body: "Get paid faster — without a developer or a bank meeting.",
    items: ["Payment links and invoices via WhatsApp or SMS", "Same-day settlement to your bank or wallet", "Free onboarding and human support in your timezone"],
  },
  {
    title: "Enterprise",
    body: "Battle-tested infrastructure for high-volume, multi-country operations.",
    items: ["Dedicated routing and capacity guarantees", "Multi-entity, multi-currency reconciliation", "Custom contracts, SLAs, and compliance reviews"],
  },
  {
    title: "Fintech startups",
    body: "Ship a fintech product without rebuilding the rails.",
    items: ["Wallets, KYC, and ledger primitives via API", "Issuing and acquiring on the same platform", "Sandbox-first developer experience"],
  },
];

const cases = [
  ["Marketplaces", "Split payments, escrow, and seller payouts."],
  ["SaaS", "Recurring billing on cards and mobile money."],
  ["Logistics", "Cash-on-delivery digitised with mobile money."],
  ["Travel & hospitality", "Multi-currency cards and FX."],
  ["Education", "Term fees collected at scale, reconciled by student."],
  ["NGOs", "Cross-border donations and disbursements at low cost."],
];

export default function IndustriesPage() {
  return (
    <>
      <PageHero
        eyebrow="Industries"
        title="From corner shop to continent — the same payments stack."
        description="Whether you sell online to one city or operate across six countries, ImaraPay is tuned for the realities of East African commerce."
      />
      <section className="py-20 sm:py-24">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            {industries.map((industry) => (
              <article key={industry.title} className="rounded-2xl border border-ink-100 bg-white p-7 shadow-sm shadow-ink-900/[0.03]">
                <h2 className="text-xl font-semibold tracking-tight text-ink-900">{industry.title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-600">{industry.body}</p>
                <ul className="mt-5 space-y-3">
                  {industry.items.map((item) => (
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
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Use cases</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Built for the way you actually do business.</h2>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cases.map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-ink-100 bg-white p-6">
                <h3 className="font-semibold tracking-tight text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </div>
            ))}
          </div>
          <figure className="mx-auto mt-14 max-w-3xl rounded-[2rem] border border-ink-100 bg-white p-8 text-center shadow-sm shadow-ink-900/[0.03] sm:p-12">
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Case study</p>
            <blockquote className="mt-4 text-balance text-2xl leading-9 font-medium tracking-tight text-ink-900">
              “We launched in four countries with one integration. M-Pesa, MTN MoMo, EVC Plus, and Visa — all in the same checkout.”
            </blockquote>
            <figcaption className="mt-6 text-sm text-ink-500">
              Daniel Kamau, CTO at Tembo Logistics. Processing $4M/month across Kenya, Uganda, Tanzania, and Somalia.
            </figcaption>
          </figure>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
