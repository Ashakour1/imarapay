import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowIcon, CheckIcon } from "@/components/icons";
import { CtaBand } from "@/components/cta";
import { Badge, Button, Container } from "@/components/ui";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: "About",
  description: "ImaraPay is a unified payment gateway by Imara Financial Technologies: mobile money, cards, bank transfers and wallets through a single integration.",
};

const offices = [
  { city: "Nairobi", country: "Kenya", note: "Headquarters", hq: true },
  { city: "Mogadishu", country: "Somalia", note: "Somalia office" },
];

const facts = [
  ["Company", "Imara Financial Technologies"],
  ["Founded", "2025"],
  ["Headquarters", "Nairobi, Kenya"],
];

const methods = [
  { title: "Mobile money", body: "EVC Plus, Zaad, Sahal, M-Pesa and more.", icon: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 15h2" },
  { title: "Card payments", body: "Visa and Mastercard, local and international.", icon: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18M7 15h3" },
  { title: "Bank transfers", body: "Collect and pay out straight from bank accounts.", icon: "M3 10h18M5 10V8l7-4 7 4v2M6 10v7M10 10v7M14 10v7M18 10v7M4 20h16" },
  { title: "Digital wallets", body: "The wallets your customers already use.", icon: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm12 5h4M4 9h16" },
];

const uses = ["Online payments", "Merchant collections", "Crowdfunding", "Digital invoicing", "Subscriptions", "Cross-border payments"];

const values = [
  { title: "Innovation", body: "Building technology that solves real financial challenges.", icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3Z" },
  { title: "Trust and integrity", body: "Putting transparency and accountability at the heart of everything we do.", icon: "M7 11l3 3 7-7M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0" },
  { title: "Security", body: "Prioritising the protection of financial transactions and customer information.", icon: "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4" },
  { title: "Financial inclusion", body: "Making digital payment infrastructure accessible to everyone.", icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8" },
  { title: "Customer focus", body: "Creating solutions that support business growth.", icon: "M4 19V5M4 19h16M8 15l3-4 3 2 5-6" },
  { title: "Reliability", body: "Building dependable and scalable payment infrastructure.", icon: "M13 3 4 14h6l-1 7 9-11h-6l1-7Z" },
  { title: "Excellence", body: "Maintaining high standards in technology and service delivery.", icon: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" },
];

const Icon = ({ d, className = "h-5 w-5" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const AboutPage = () => (
  <>
    {/* Hero */}
    <section className="relative overflow-hidden border-b border-ink-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-gradient-to-b from-brand-50/70 to-white" />
      <Container className="relative pt-14 pb-20 sm:pt-20 sm:pb-24">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
          <div className="min-w-0">
            <Badge dot>About ImaraPay</Badge>
            <h1 className="mt-6 max-w-xl text-balance text-[2.5rem] leading-[1.06] font-semibold tracking-[-0.035em] text-ink-900 sm:text-5xl lg:text-[3.4rem]">
              Building the <span className="text-brand-600">future of payments</span>.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-ink-600">
              ImaraPay is a unified payment gateway and financial infrastructure platform by Imara Financial Technologies. One integration lets businesses, financial institutions, organisations and individuals accept, process and manage local and international payments.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button href="/contact" size="md">
                Talk to us
                <ArrowIcon />
              </Button>
              <Button href="/careers" size="md" variant="secondary">
                Join the team
              </Button>
            </div>
          </div>

          {/* Offices card */}
          <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-6 text-white shadow-xl shadow-brand-900/20 sm:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{ backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)", backgroundSize: "18px 18px" }}
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-4">
                <Image src="/logo-dark.png" alt="ImaraPay" width={784} height={172} className="h-7 w-auto" style={{ width: "auto" }} />
                <span className="font-mono text-xs text-ink-400">1.29°S · 36.82°E</span>
              </div>
              <p className="mt-8 text-sm text-ink-400">Headquartered in</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight">Nairobi, Kenya</p>
              <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/10 pt-6">
                {offices.map((o) => (
                  <li key={o.city} className="flex items-start gap-2.5">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${o.hq ? "bg-brand-400 shadow-[0_0_0_4px_rgba(60,198,122,0.2)]" : "bg-white/40"}`} />
                    <span>
                      <span className={`block text-sm ${o.hq ? "font-semibold text-white" : "text-ink-200"}`}>
                        {o.city}, {o.country}
                      </span>
                      <span className="block text-xs text-ink-500">{o.note}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-8 rounded-2xl bg-white/[0.06] px-4 py-3 text-sm leading-6 text-ink-300 ring-1 ring-white/10">
                Starting in Kenya and Somalia, with a long-term ambition to connect African businesses to the global economy.
              </p>
            </div>
          </div>
        </div>
      </Container>
    </section>

    {/* Facts */}
    <section className="border-b border-ink-100">
      <Container>
        <dl className="grid divide-ink-100 sm:grid-cols-3 sm:divide-x">
          {facts.map(([label, value]) => (
            <div key={label} className="py-6 sm:px-8 sm:py-8 sm:first:pl-0">
              <dt className="text-xs font-semibold tracking-wider text-ink-500 uppercase">{label}</dt>
              <dd className="mt-2 text-base font-semibold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>

    {/* One platform */}
    <section className="py-20 sm:py-24">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="max-w-xl">
            <Badge>What we&apos;re building</Badge>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">A simpler, more connected payment ecosystem.</h2>
            <p className="mt-5 text-lg leading-8 text-ink-600">
              ImaraPay brings mobile money, card payments, bank transfers, digital wallets and other payment methods together in one place, so businesses no longer have to manage many payment providers.
            </p>
            <p className="mt-4 text-lg leading-8 text-ink-600">From online checkout to cross-border payments, we aim to provide the financial infrastructure businesses need to grow in an increasingly digital world.</p>
            <ul className="mt-8 flex flex-wrap gap-2">
              {uses.map((u) => (
                <li key={u} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-ink-700 ring-1 ring-ink-200">
                  <CheckIcon className="h-4 w-4 text-brand-600" />
                  {u}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <div className="grid gap-4 sm:grid-cols-2">
              {methods.map((m) => (
                <article key={m.title} className="rounded-2xl border border-ink-100 bg-white p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                    <Icon d={m.icon} />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink-900">{m.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink-600">{m.body}</p>
                </article>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-brand-600 px-6 py-5 text-white">
              <p className="text-lg font-semibold tracking-tight">One integration. One dashboard.</p>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15">
                <ArrowIcon className="h-4 w-4" />
              </span>
            </div>
          </div>
        </div>
      </Container>
    </section>

    {/* Mission & vision */}
    <section className="border-y border-ink-100 bg-ink-50/50 py-20 sm:py-24">
      <Container>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-ink-100 bg-white p-8 sm:p-10">
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Our vision</p>
            <p className="mt-4 text-2xl leading-snug font-semibold tracking-tight text-balance text-ink-900 sm:text-3xl">
              To become a globally recognised payment infrastructure platform originating from Africa, connecting businesses and communities to the global financial ecosystem.
            </p>
          </div>
          <div className="rounded-3xl border border-ink-100 bg-white p-8 sm:p-10">
            <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Our mission</p>
            <p className="mt-4 text-2xl leading-snug font-semibold tracking-tight text-balance text-ink-900 sm:text-3xl">
              To simplify digital payments through secure, affordable and innovative financial technology that empowers businesses, promotes financial inclusion and removes barriers to global commerce.
            </p>
          </div>
        </div>
      </Container>
    </section>

    {/* Values */}
    <section className="py-20 sm:py-24">
      <Container>
        <div className="max-w-2xl">
          <Badge>Core values</Badge>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">What we stand for.</h2>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {values.map((v) => (
            <article key={v.title} className="group rounded-2xl border border-ink-100 bg-white p-6 transition-colors hover:border-brand-200">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors group-hover:bg-brand-100">
                <Icon d={v.icon} />
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink-900">{v.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-600">{v.body}</p>
            </article>
          ))}
          <article className="flex flex-col justify-between rounded-2xl bg-ink-950 p-6 text-white">
            <Image src="/logo-dark.png" alt="ImaraPay" width={784} height={172} className="h-6 w-auto self-start" style={{ width: "auto" }} />
            <p className="mt-8 text-2xl leading-tight font-semibold tracking-tight">{brand.tagline}</p>
          </article>
        </div>
      </Container>
    </section>

    {/* Built for Africa */}
    <section className="pb-20 sm:pb-24">
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 px-6 py-14 text-white sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.08]"
            style={{ backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)", backgroundSize: "20px 20px" }}
          />
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">Built for Africa. Connected to the world.</h2>
            <div className="grid gap-4 text-lg leading-8 text-brand-50">
              <p>We believe every business, whatever its size or location, deserves access to modern payment infrastructure.</p>
              <p>Our ambition is to bridge local and international financial networks, creating new opportunities for businesses, entrepreneurs and communities across Africa and beyond.</p>
            </div>
          </div>
        </div>
      </Container>
    </section>

    {/* Parent company, careers, press */}
    <section id="press" className="scroll-mt-24 pb-20 sm:pb-24">
      <Container>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex flex-col justify-between gap-8 rounded-3xl border border-ink-100 bg-gradient-to-br from-brand-50 to-white p-8 lg:col-span-1">
            <div>
              <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Our parent company</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink-900">Imara Financial Technologies</h2>
              <p className="mt-3 text-sm leading-6 text-ink-600">
                ImaraPay is the flagship product of Imara Financial Technologies, a financial technology company building the next generation of payment and banking infrastructure. Together, we&apos;re working towards a more connected, inclusive and digital financial future.
              </p>
            </div>
          </div>
          <div className="flex flex-col justify-between gap-8 rounded-3xl border border-ink-100 bg-white p-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase">Careers</p>
              <h2 className="mt-3 text-xl font-semibold tracking-tight text-ink-900">Build the future of African payments with us.</h2>
              <p className="mt-3 text-sm leading-6 text-ink-600">We&apos;re hiring engineers, operators and risk specialists in Nairobi, Mogadishu and remote.</p>
            </div>
            <Link href="/careers" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
              See open roles
              <ArrowIcon />
            </Link>
          </div>
          <div className="flex flex-col justify-between gap-8 rounded-3xl border border-ink-100 bg-white p-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase">Press</p>
              <h2 className="mt-3 text-xl font-semibold tracking-tight text-ink-900">Writing about ImaraPay?</h2>
              <p className="mt-3 text-sm leading-6 text-ink-600">For interviews, logos and company information, contact our press team.</p>
            </div>
            <Link href="mailto:press@getimarapay.com" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
              press@getimarapay.com
              <ArrowIcon />
            </Link>
          </div>
        </div>
        <p className="mt-10 text-center text-sm text-ink-500">
          <span className="font-semibold text-ink-900">{brand.name}</span> · {brand.tagline} · A product of {brand.legalName}.
        </p>
      </Container>
    </section>

    <CtaBand />
  </>
);

export default AboutPage;
