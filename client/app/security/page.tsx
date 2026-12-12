import type { Metadata } from "next";
import { CheckIcon } from "@/components/icons";
import { CtaBand } from "@/components/cta";
import { Container, PageHero } from "@/components/ui";
import { mail } from "@/lib/brand";

export const metadata: Metadata = { title: "Security" };

const pillars = [
  ["Encryption everywhere", "TLS 1.3 in transit and AES-256 at rest. Card data is tokenised on entry and never reaches your servers."],
  ["Fraud & risk", "Machine-learning fraud scoring, velocity rules, and 3-D Secure 2 step-up — tunable per merchant."],
  ["Resilient infrastructure", "Multi-region active-active architecture. 99.99% uptime SLA with public status page and post-mortems."],
  ["Access controls", "SSO, role-based access, granular permissions, and full audit logs across the dashboard and API."],
];

const certs = [
  ["PCI DSS Level 1", "Highest tier of card-data security, audited annually by a QSA."],
  ["ISO/IEC 27001", "Information security management system, certified end-to-end."],
  ["SOC 2 Type II", "Security, availability, and confidentiality controls audited continuously."],
  ["Local licensing", "Authorised payment service provider in KE, UG, TZ, RW, and SO."],
];

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security"
        title="Security and compliance, treated as table stakes."
        description="ImaraPay is built to meet the same bar as the global processors we connect to — and the local regulators we operate under. Trust isn't a tagline; it's how we engineer."
      />
      <section className="py-8 pb-20 sm:pb-24">
        <Container>
          <div className="grid gap-6 md:grid-cols-2">
            {pillars.map(([title, body]) => (
              <article key={title} className="rounded-2xl border border-ink-100 bg-white p-7 shadow-sm shadow-ink-900/[0.03]">
                <h2 className="text-lg font-semibold tracking-tight text-ink-900">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Certifications</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Compliant by independent audit, not by claim.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-ink-600">We invest in the certifications that matter to your security and procurement teams.</p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {certs.map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-ink-100 bg-white p-6">
                <h3 className="font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
      <section className="py-20 sm:py-24">
        <Container>
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Data protection</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Your data, your customers&apos; data — under your control.</h2>
              <p className="mt-5 text-lg leading-8 text-ink-600">
                ImaraPay is a data processor, not a data broker. We aligned our practices with Kenya&apos;s Data Protection Act, GDPR principles, and local regulator requirements across the region.
              </p>
            </div>
            <ul className="space-y-3 text-sm text-ink-700">
              {[
                "Region-pinned data residency for KE, UG, TZ, RW, SO",
                "Customer data isolation per merchant account",
                "Configurable retention, deletion, and export",
                "Data Processing Agreement available on request",
                "Quarterly penetration tests by independent firms",
                "Dedicated security contact and PGP key",
              ].map((item) => (
                <li key={item} className="flex gap-3 rounded-xl border border-ink-100 bg-white px-4 py-3">
                  <CheckIcon className="mt-0.5 h-5 w-5 flex-none text-brand-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            {[
              ["99.99%", "uptime SLA", "Trailing 90 days"],
              ["< 250ms", "p95", "API latency"],
              [mail("security"), "Vulnerability disclosure", "Report a finding"],
            ].map(([value, label, note]) => (
              <div key={label} className="rounded-2xl border border-ink-100 bg-ink-50/50 p-6">
                <p className="font-mono text-lg font-semibold text-ink-900">{value}</p>
                <p className="mt-1 text-sm font-medium text-ink-700">{label}</p>
                <p className="mt-1 text-xs text-ink-500">{note}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
