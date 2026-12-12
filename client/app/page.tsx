import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowIcon, CheckIcon } from "@/components/icons";
import { AvatarCircles } from "@/components/avatar-circles";
import { Badge, Button, Container, SectionIntro } from "@/components/ui";
import { CtaBand } from "@/components/cta";
import { FeeCalculator } from "@/components/fee-calculator";
import { HeroFlow } from "@/components/hero-flow";
import { DOCS_URL, SIGN_UP_URL } from "@/lib/links";

const partners = [
  { src: "/logos/safaricom.png", alt: "Safaricom logo" },
  { src: "/logos/mtn.png", alt: "MTN logo" },
  { src: "/logos/airtellogo.png", alt: "Airtel logo" },
  { src: "/logos/hormuud.png", alt: "Hormuud Telecom logo" },
  { src: "/logos/Mastercard.svg", alt: "Mastercard logo" },
  { src: "/logos/mpesa.png", alt: "Mpesa logo" },
  { src: "/logos/evcplus.webp", alt: "EVC Plus logo" },
  { src: "/logos/equitybank.png", alt: "Equity Bank logo" },
  { src: "/logos/Kcb.png", alt: "KCB logo" },
  { src: "/logos/stripe.png", alt: "Stripe logo" },
  { src: "/logos/visa.svg", alt: "Visa logo" },
];

const countries = [
  { name: "Ethiopia", code: "et", left: "74%", top: "42%" },
  { name: "Somalia", code: "so", left: "82%", top: "47%" },
  { name: "South Sudan", code: "ss", left: "67%", top: "43%" },
  { name: "Uganda", code: "ug", left: "67%", top: "54%" },
  { name: "Kenya", code: "ke", left: "74%", top: "54%" },
  { name: "Rwanda", code: "rw", left: "64%", top: "56%" },
  { name: "Tanzania", code: "tz", left: "70%", top: "61%" },
];

// Somalia and Kenya first: where ImaraPay starts.
const ORDER = ["so", "ke", "et", "ug", "tz", "rw", "ss"];
const heroCountries = [...countries].sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code));

// Big card markets shown after the home countries (diaspora corridors first).
const cardCountries = [
  { name: "United Kingdom", code: "gb" },
  { name: "United States", code: "us" },
  { name: "United Arab Emirates", code: "ae" },
  { name: "Saudi Arabia", code: "sa" },
  { name: "Canada", code: "ca" },
];

const Icon = ({ d, className = "h-5 w-5" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d={d} />
  </svg>
);

const ICONS = {
  phone: "M9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5v-13A2.5 2.5 0 0 1 9.5 3ZM11 18h2",
  shield: "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3ZM9 12l2 2 4-4",
  chart: "M4 20V8M10 20V4M16 20v-8M22 20H2",
  lock: "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0v3",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2",
  cart: "M3 4h2l2.4 12.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L20.5 8H7M9.5 20h.01M17 20h.01",
  store: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10M8 7h3M8 11h3M8 15h3",
  server: "M4.5 4h15A1.5 1.5 0 0 1 21 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 8.5v-3A1.5 1.5 0 0 1 4.5 4ZM4.5 14h15a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-3A1.5 1.5 0 0 1 4.5 14ZM7 7h.01M7 17h.01",
  spark: "M12 4v4M12 16v4M4 12h4M16 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3",
  users: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  wallet: "M4 7a2 2 0 0 1 2-2h12v4M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2ZM16 14h.01",
  toggle: "M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7ZM16 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
};

const IconTile = ({ d, dark = false }: { d: string; dark?: boolean }) => (
  <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${dark ? "bg-white/10 text-brand-300 ring-white/15" : "bg-brand-50 text-brand-700 ring-brand-100"}`}>
    <Icon d={d} />
  </span>
);

const steps = [
  { title: "Your customer chooses how to pay", body: "EVC Plus, Zaad, Sahal, M-Pesa or card, on your own checkout or a page we host for you." },
  { title: "We send the payment request", body: "ImaraPay routes it to the right operator. The customer approves with their PIN, and you know the result in seconds." },
  { title: "The money reaches your balance", body: "Fees come off automatically. Pay out to your bank or mobile wallet whenever you like." },
];

const moreServices = [
  { icon: ICONS.users, title: "Customer profiles", body: "A profile for every phone that pays, with totals and repeat buyers." },
  { icon: ICONS.chart, title: "Reports and exports", body: "Sales, fees and payouts per day, method and currency. Download as CSV." },
  { icon: ICONS.shield, title: "Team roles", body: "Invite admins, developers and viewers. Each sees only what they need." },
  { icon: ICONS.toggle, title: "Test mode", body: "Try every flow with test keys before a single real payment." },
];

const audiences = [
  { icon: ICONS.cart, title: "E-commerce", body: "Checkout with mobile money and cards in one flow, built for real networks." },
  { icon: ICONS.store, title: "Small businesses", body: "Payment links and fast payouts without a payments team." },
  { icon: ICONS.server, title: "Enterprise", body: "Volume, many countries and reconciliation at the scale you run." },
  { icon: ICONS.spark, title: "Fintech", body: "API-first building blocks for wallets, payouts and new products." },
];

const security = [
  { icon: ICONS.shield, title: "Compliance-ready", body: "PCI DSS, ISO 27001 and SOC 2 practices, so your auditors see a mature control environment." },
  { icon: ICONS.lock, title: "Encryption everywhere", body: "Phone numbers encrypted at rest, tokenised cards and TLS on every API call and dashboard session." },
  { icon: ICONS.clock, title: "Always-on operations", body: "Uptime targets, incident response in your timezone and a status page you can subscribe to." },
];

const Check = ({ children, dark = false }: { children: ReactNode; dark?: boolean }) => (
  <li className="flex items-start gap-2.5">
    <CheckIcon className={`mt-0.5 h-4 w-4 flex-none ${dark ? "text-brand-400" : "text-brand-600"}`} />
    <span>{children}</span>
  </li>
);

const MoreLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
    {children}
    <ArrowIcon />
  </Link>
);

const ServiceRow = ({ n, title, body, points, link, visual, flip = false }: { n: string; title: string; body: string; points: string[]; link: { href: string; label: string }; visual: ReactNode; flip?: boolean }) => (
  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
    <div className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
      <p className="font-mono text-xs font-semibold tracking-wider text-brand-600">{n}</p>
      <h3 className="mt-3 text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl">{title}</h3>
      <p className="mt-4 text-base leading-7 text-ink-600">{body}</p>
      <ul className="mt-6 grid gap-3 text-sm text-ink-700">
        {points.map((p) => (
          <Check key={p}>{p}</Check>
        ))}
      </ul>
      <div className="mt-7">
        <MoreLink href={link.href}>{link.label}</MoreLink>
      </div>
    </div>
    <div aria-hidden="true" className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>
      {visual}
    </div>
  </div>
);

const Panel = ({ tone, children }: { tone: "green" | "light" | "brand" | "dark"; children: ReactNode }) => {
  const tones = { green: "bg-brand-50 ring-brand-100", light: "bg-ink-50 ring-ink-100", brand: "bg-brand-700 ring-brand-800", dark: "bg-ink-950 ring-ink-900" };
  return <div className={`rounded-3xl p-6 ring-1 sm:p-10 ${tones[tone]}`}>{children}</div>;
};

const HostedPageVisual = () => (
  <Panel tone="light">
    <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border border-ink-200 bg-white">
      <div className="flex items-center gap-2 border-b border-ink-100 bg-ink-50 px-3 py-2">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-2 w-2 rounded-full bg-ink-200" />
          ))}
        </span>
        <span className="mx-auto truncate text-[11px] text-ink-500">pay.getimarapay.com/atlas-trading</span>
      </div>
      <div className="p-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink-900 text-[11px] font-semibold text-white">AT</span>
          <span className="text-sm font-semibold text-ink-900">Atlas Trading</span>
        </div>
        <dl className="mt-5 grid gap-2 text-sm">
          <div className="flex justify-between text-ink-600">
            <dt>Wireless earbuds</dt>
            <dd className="tabular-nums">$45.00</dd>
          </div>
          <div className="flex justify-between text-ink-600">
            <dt>Delivery</dt>
            <dd className="tabular-nums">$3.00</dd>
          </div>
          <div className="flex justify-between border-t border-ink-100 pt-2 font-semibold text-ink-900">
            <dt>Total</dt>
            <dd className="tabular-nums">$48.00</dd>
          </div>
        </dl>
        <p className="mt-5 text-xs font-medium text-ink-500">Mobile money</p>
        <ul className="mt-2 grid grid-cols-4 gap-2 text-[11px]">
          {[
            { name: "Airtel", logo: "/logos/airtellogo.png" },
            { name: "MTN", logo: "/logos/mtn.png" },
            { name: "M-Pesa", logo: "/logos/mpesa.png" },
            { name: "EVC Plus", logo: "/logos/evcplus.webp" },
          ].map((m) => (
            <li key={m.name} className={`flex flex-col items-center gap-1.5 rounded-lg px-1 py-2 ring-1 ${m.name === "M-Pesa" ? "bg-brand-50 font-semibold text-brand-800 ring-brand-500" : "text-ink-600 ring-ink-100"}`}>
              <Image src={m.logo} alt="" width={48} height={20} className="h-5 w-auto object-contain" style={{ width: "auto" }} />
              {m.name}
            </li>
          ))}
        </ul>
        <span className="mt-4 flex h-10 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">Pay $48.00</span>
      </div>
    </div>
  </Panel>
);

const LinkVisual = () => (
  <Panel tone="green">
    <div className="mx-auto grid max-w-sm gap-3 text-sm">
      <div className="max-w-[85%] justify-self-end rounded-2xl rounded-tr-md bg-white p-3 ring-1 ring-brand-100">
        <p className="text-ink-800">Hi Abdi, here is your invoice for the TV stand.</p>
        <div className="mt-2.5 overflow-hidden rounded-xl bg-ink-50 ring-1 ring-ink-100">
          <div className="flex items-center justify-between px-3 py-2.5">
            <span>
              <span className="block font-semibold text-ink-900">Pay Atlas Trading</span>
              <span className="block text-xs text-ink-500">pay.getimarapay.com/l/inv-2041</span>
            </span>
            <span className="font-semibold text-ink-900 tabular-nums">$25.00</span>
          </div>
        </div>
      </div>
      <p className="max-w-[60%] rounded-2xl rounded-tl-md bg-white px-3 py-2 text-ink-800 ring-1 ring-brand-100">Paid, thank you!</p>
      <p className="flex items-center justify-center gap-2 pt-1 text-xs font-medium text-brand-800">
        <span className="grid h-4 w-4 place-items-center rounded-full bg-brand-600 text-white">
          <CheckIcon className="h-3 w-3" />
        </span>
        $25.00 received with EVC Plus
      </p>
    </div>
  </Panel>
);

const CrowdfundingVisual = () => (
  <Panel tone="brand">
    <div className="rounded-2xl bg-white p-5">
      <p className="text-xs text-ink-500">Open Hands Foundation</p>
      <p className="mt-1 text-lg font-semibold tracking-tight text-ink-900">Clean water for rural schools</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink-100">
        <span className="block h-full w-[68%] rounded-full bg-brand-600" />
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span>
          <span className="font-semibold text-ink-900 tabular-nums">$6,840</span> <span className="text-ink-500">of $10,000</span>
        </span>
        <span className="text-ink-500">214 supporters</span>
      </div>
      <ul className="mt-5 grid grid-cols-3 gap-2 text-sm">
        {["$5", "$10", "$25"].map((a, i) => (
          <li key={a} className={`rounded-lg py-2 text-center ring-1 ${i === 2 ? "bg-brand-50 font-semibold text-brand-800 ring-brand-500" : "text-ink-700 ring-ink-100"}`}>
            {a}
          </li>
        ))}
      </ul>
      <span className="mt-4 flex h-10 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">Give $25</span>
      <p className="mt-3 text-center text-xs text-ink-500">With EVC Plus, Zaad, M-Pesa or card</p>
    </div>
  </Panel>
);

const ApiVisual = () => (
  <Panel tone="dark">
    <pre className="overflow-x-auto font-mono text-[12.5px] leading-relaxed text-ink-200">
      <span className="text-brand-400">POST</span> <span className="text-ink-400">/v1/payments</span>
      {"\n{ "}
      <span className="text-brand-300">&quot;amount&quot;</span>: 48.00, <span className="text-brand-300">&quot;currency&quot;</span>: &quot;USD&quot;,{"\n  "}
      <span className="text-brand-300">&quot;method&quot;</span>: &quot;evc_plus&quot;, <span className="text-brand-300">&quot;phone&quot;</span>: &quot;+252615551234&quot; {"}"}
    </pre>
    <div className="my-5 border-t border-dashed border-white/15" />
    <p className="font-mono text-[11px] tracking-wider text-ink-400 uppercase">Webhook to your server</p>
    <pre className="mt-2 overflow-x-auto font-mono text-[12.5px] leading-relaxed text-ink-200">
      {"{ "}
      <span className="text-brand-300">&quot;type&quot;</span>: <span className="text-brand-400">&quot;payment.succeeded&quot;</span>,{"\n  "}
      <span className="text-brand-300">&quot;data&quot;</span>: {"{ "}
      <span className="text-brand-300">&quot;id&quot;</span>: &quot;txn_d9u32LdHof&quot;, <span className="text-brand-300">&quot;net&quot;</span>: 47.04 {"} }"}
    </pre>
  </Panel>
);

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <Container className="relative pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10">
            <div className="min-w-0">
              <h1 className="max-w-xl text-balance text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.04em] text-ink-900 sm:text-[3.4rem] lg:text-[4rem]">
                Get paid from{" "}
                <span className="whitespace-nowrap text-brand-600">every wallet</span>{" "}
                in East Africa.
              </h1>
              <p className="mt-7 max-w-lg text-lg leading-8 text-ink-600">
                EVC&nbsp;Plus, Zaad, Sahal, M&#8209;Pesa, Airtel, MTN and cards through one API. Your customer confirms with their PIN, and the money lands in your balance, ready to pay out.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button href={SIGN_UP_URL} size="md">
                  Start accepting payments
                  <ArrowIcon />
                </Button>
                <Button href={DOCS_URL} size="md" variant="secondary">
                  Read the docs
                </Button>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-600">
                <Check>No setup or monthly fees</Check>
                <Check>Free test mode</Check>
                <Check>Payouts to bank or wallet</Check>
              </ul>
              <div className="mt-10 max-w-lg border-t border-ink-100 pt-6">
                <AvatarCircles
                  avatars={[...heroCountries, ...cardCountries].map((c) => ({ imageUrl: `https://flagcdn.com/${c.code}.svg`, name: c.name }))}
                  more={<span className="text-[10px] font-semibold sm:text-[11px]">100+</span>}
                />
              </div>
            </div>

            <HeroFlow />
          </div>
        </Container>
      </section>

      {/* Partners */}
      <div className="border-y border-ink-100 py-10">
        <Container>
          <p className="text-center text-xs font-semibold tracking-wider text-ink-500 uppercase">Integrated with the rails East Africa pays with</p>
          <div className="marquee-mask mt-6 overflow-hidden">
            <ul className="marquee-track flex flex-nowrap items-center" aria-label="Partner network">
              {[...partners, ...partners].map((partner, index) => (
                <li key={`${partner.alt}-${index}`} aria-hidden={index >= partners.length ? true : undefined} className="flex h-14 shrink-0 items-center justify-center pr-12 sm:pr-16">
                  <Image src={partner.src} alt={partner.alt} width={160} height={40} className="h-9 w-auto max-w-[150px] object-contain" style={{ width: "auto" }} />
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </div>

      {/* How we work */}
      <section className="border-y border-ink-100 bg-ink-50/50 py-20 sm:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
            <div className="max-w-xl">
              <Badge>How we work</Badge>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">We sit between your business and every wallet.</h2>
              <p className="mt-5 text-lg leading-8 text-ink-600">
                ImaraPay connects to the mobile money operators, card networks and banks for you. You verify your business once and integrate once. We handle the rest: sending payment requests, confirming results and settling the money to your balance.
              </p>
            </div>
            <ol className="divide-y divide-ink-200 border-y border-ink-200">
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-6 py-7">
                  <span className="w-8 shrink-0 font-mono text-sm font-semibold text-brand-600 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight text-ink-900">{s.title}</h3>
                    <p className="mt-1.5 leading-7 text-ink-600">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      {/* Services */}
      <section id="services" className="scroll-mt-20 py-20 sm:py-28">
        <Container>
          <SectionIntro
            eyebrow="Our services"
            title="Four ways to get paid."
            description="Build payments into your app, send customers to a page we host, share a link, or raise money for a cause. All in one account."
          />

          <div className="mt-20 grid gap-24">
            <ServiceRow
              n="01"
              title="API-based integrations"
              body="Add payments to your website, app or system with one REST API. We send the prompt to your customer's phone and tell your server the result."
              points={["One request for every wallet and card", "Test keys and a sandbox from day one", "Signed webhooks and safe retries"]}
              link={{ href: DOCS_URL, label: "Read the docs" }}
              visual={<ApiVisual />}
            />
            <ServiceRow
              n="02"
              title="Hosted pages"
              body="A ready-made checkout page with your name on it. Send customers there from your site and get them back when they've paid. No code for the payment form."
              points={["Your business name and order summary", "Customers pick their wallet or card", "Back to your site with the result"]}
              link={{ href: "/solutions", label: "See hosted pages" }}
              visual={<HostedPageVisual />}
              flip
            />
            <ServiceRow
              n="03"
              title="Payment links"
              body="No website needed. Create a link in your dashboard and send it by WhatsApp, SMS or email. Your customer taps it and pays from their phone."
              points={["Create a link in seconds", "Share it anywhere you talk to customers", "See it paid in your dashboard right away"]}
              link={{ href: "/solutions", label: "Explore payment links" }}
              visual={<LinkVisual />}
            />
            <ServiceRow
              n="04"
              title="Crowdfunding"
              body="Raise money for a cause, a project or your community. Share one campaign page and let supporters give from any wallet or card."
              points={["A campaign page with a goal and progress bar", "Supporters choose an amount and pay in seconds", "Every gift lands in your balance, ready to pay out"]}
              link={{ href: "/contact", label: "Start a campaign" }}
              visual={<CrowdfundingVisual />}
              flip
            />
          </div>

          <p className="mt-24 text-center text-sm font-semibold text-ink-900">Included with every service</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {moreServices.map((m) => (
              <div key={m.title} className="rounded-2xl border border-ink-100 bg-white p-6 transition-colors hover:border-brand-200">
                <IconTile d={m.icon} />
                <h3 className="mt-4 font-semibold tracking-tight text-ink-900">{m.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-ink-600">{m.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Who we serve */}
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionIntro align="left" eyebrow="Who we serve" title="From corner shops to fintech platforms." />
            <MoreLink href="/industries">Explore industries</MoreLink>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {audiences.map((a) => (
              <Link key={a.title} href="/industries" className="group flex flex-col rounded-3xl border border-ink-100 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg hover:shadow-brand-900/5">
                <IconTile d={a.icon} />
                <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink-900">{a.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-ink-600">{a.body}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 transition-transform group-hover:translate-x-0.5">
                  Learn more
                  <ArrowIcon />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Coverage */}
      <section className="py-20 sm:py-24">
        <Container>
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Badge>Coverage</Badge>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Live in East Africa. Connected to the world.</h2>
              <p className="mt-5 text-lg leading-8 text-ink-600">
                Direct integrations with the region&apos;s leading mobile money operators and banks, connected to global rails so you can sell anywhere.
              </p>
              <ul className="mt-8 grid gap-3 text-sm text-ink-700">
                <Check>Direct telco integrations with Safaricom, MTN, Airtel, Hormuud and Telesom</Check>
                <Check>Cards on Visa, Mastercard and regional issuers</Check>
                <Check>Balances in USD, KES, UGX, TZS, RWF, ETB and SOS</Check>
                <Check>Payouts to your bank or mobile wallet</Check>
              </ul>
            </div>
            <div className="relative">
              <div className="relative aspect-square w-full">
                <Image src="/Eastern-Africa-map.svg" alt="Map of Africa with East African countries highlighted" fill className="object-contain" />
                <ul className="absolute inset-0">
                  {countries.map((country) => (
                    <li key={country.code} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: country.left, top: country.top }}>
                      <div className="group relative flex flex-col items-center">
                        <div className="relative h-4 w-6 overflow-hidden rounded-[2px] shadow-sm shadow-brand-900/20 ring-1 ring-white/90 transition-transform group-hover:scale-110 sm:h-5 sm:w-7">
                          <Image src={`https://flagcdn.com/${country.code}.svg`} alt={`${country.name} flag`} fill className="object-cover" unoptimized />
                        </div>
                        <span className="pointer-events-none mt-1 rounded-sm bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-ink-800 shadow-sm ring-1 ring-ink-100 backdrop-blur">{country.name}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Security */}
      <section className="bg-ink-950 py-20 sm:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
            <div>
              <span className="inline-block text-xs font-semibold tracking-[0.16em] text-brand-300 uppercase">Security and trust</span>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">Your money and data deserve grown-up infrastructure.</h2>
              <p className="mt-5 text-lg leading-8 text-ink-300">Built for regulated environments, with audit trails and the controls finance teams expect.</p>
              <Link href="/security" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-300 hover:text-brand-200">
                How we protect every transaction
                <ArrowIcon />
              </Link>
            </div>
            <div className="grid gap-4">
              {security.map((s) => (
                <div key={s.title} className="flex gap-4 rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
                  <IconTile d={s.icon} dark />
                  <div>
                    <h3 className="font-semibold tracking-tight text-white">{s.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink-300">{s.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Pricing */}
      <section id="fees" className="scroll-mt-20 py-20 sm:py-24">
        <Container>
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <Badge>Pricing</Badge>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">See exactly what you&apos;ll receive.</h2>
            <p className="mt-5 text-balance text-lg leading-8 text-ink-600">One simple fee per successful payment. No setup costs, no monthly minimums. Try an amount below.</p>
          </div>
          <FeeCalculator />
          <p className="mt-6 text-center">
            <MoreLink href="/pricing">Full pricing and volume discounts</MoreLink>
          </p>
        </Container>
      </section>

      {/* Testimonial */}
      <section className="bg-brand-50 py-20 sm:py-24">
        <Container>
          <figure className="mx-auto max-w-3xl text-center">
            <svg viewBox="0 0 32 32" className="mx-auto h-8 w-8 text-brand-300" fill="currentColor" aria-hidden="true">
              <path d="M10 8C6 10 4 13.5 4 18v6h9v-9H8c0-3 1.5-5 4-6l-2-1Zm15 0c-4 2-6 5.5-6 10v6h9v-9h-5c0-3 1.5-5 4-6l-2-1Z" />
            </svg>
            <blockquote className="mt-6 text-balance text-2xl leading-9 font-medium tracking-tight text-ink-900 sm:text-3xl">
              “We replaced three separate processors with ImaraPay. Settlement is faster, our reconciliation is automated, and our developers shipped in a week.”
            </blockquote>
            <figcaption className="mt-8 flex items-center justify-center gap-3 text-sm">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 font-semibold text-white">AM</span>
              <div className="text-left">
                <p className="font-semibold text-ink-900">Amina Mwangi</p>
                <p className="text-ink-500">Head of Engineering, Soko Marketplace</p>
              </div>
            </figcaption>
          </figure>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}

