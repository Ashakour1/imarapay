import type { Metadata } from "next";
import { StatusSubscribe } from "@/components/status-subscribe";
import { CtaBand } from "@/components/cta";
import { CheckIcon } from "@/components/icons";
import { Container, PageHero } from "@/components/ui";

export const metadata: Metadata = { title: "API status" };

const components = [
  ["Core API", "REST endpoints — charges, refunds, customers, payouts.", "99.998%"],
  ["Dashboard", "Merchant console, reports, team & access controls.", "99.991%"],
  ["Webhooks", "Signed event delivery and retry pipeline.", "99.996%"],
  ["Mobile money", "M-Pesa, Airtel Money, MTN MoMo across EAC.", "99.987%"],
  ["Card processing", "Visa, Mastercard, 3-D Secure 2 step-up.", "99.994%"],
  ["Bank transfers", "PesaLink, RTGS, EFT and cross-border rails.", "99.973%"],
  ["Sandbox", "Test-mode API with realistic mock data.", "99.999%"],
  ["Status page & alerts", "Public status, email and webhook subscriptions.", "100.000%"],
];

const regions = [
  ["KE", "Kenya"],
  ["UG", "Uganda"],
  ["TZ", "Tanzania"],
  ["RW", "Rwanda"],
  ["SO", "Somalia"],
];

const incidents = [
  ["Apr 18, 2026 · 27 min", "Elevated error rates on M-Pesa STK push (KE)", "An upstream timeout from Safaricom's Daraja gateway caused a spike in pending charges. Automatic retries restored delivery; no funds movement was affected."],
  ["Mar 03, 2026 · 12 min", "Scheduled failover drill — eu-west primary", "Planned active-active failover exercise. Two-second elevated latency observed on a single-digit percentage of writes during traffic shift."],
  ["Feb 11, 2026 · 9 min", "Dashboard login disruption", "An expired SSO certificate prevented new sessions on the merchant dashboard. API and webhooks were unaffected."],
];

export default function StatusPage() {
  const days = Array.from({ length: 90 }, (_, index) => index);

  return (
    <>
      <PageHero
        eyebrow="API status"
        title="All systems operational."
        description="Real-time visibility into every component of the ImaraPay platform. Updated every 60 seconds from our internal monitoring."
      />
      <section className="pb-16">
        <Container>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["99.99%", "Uptime (90d)", "Across all components"],
              ["212ms", "API latency p95", "Trailing 24 hours"],
              ["99.97%", "Webhook delivery", "First-attempt success"],
              ["0", "Open incidents", "As of now"],
            ].map(([value, label, note]) => (
              <div key={label} className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm shadow-ink-900/[0.03]">
                <p className="text-3xl font-semibold tracking-tight text-ink-900">{value}</p>
                <p className="mt-2 text-sm font-medium text-ink-800">{label}</p>
                <p className="mt-1 text-xs text-ink-500">{note}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">Service status.</h2>
          <p className="mt-3 text-ink-600">Each component reports independently. Tap a row to view 90-day history.</p>
          <div className="mt-8 overflow-hidden rounded-2xl border border-ink-100 bg-white">
            <div className="hidden grid-cols-12 border-b border-ink-100 px-5 py-3 text-xs font-semibold tracking-wider text-ink-500 uppercase sm:grid">
              <span className="col-span-7">Component</span>
              <span className="col-span-3">Status</span>
              <span className="col-span-2 text-right">Uptime · 90d</span>
            </div>
            <ul>
              {components.map(([name, detail, uptime]) => (
                <li key={name} className="grid gap-2 border-b border-ink-100 px-5 py-4 last:border-0 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-7">
                    <p className="font-semibold text-ink-900">{name}</p>
                    <p className="text-sm text-ink-500">{detail}</p>
                  </div>
                  <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 sm:col-span-3">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Operational
                  </p>
                  <p className="font-mono text-sm text-ink-800 sm:col-span-2 sm:text-right">{uptime}</p>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>
      <section className="py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">The last 90 days, at a glance.</h2>
          <p className="mt-3 text-ink-600">Each bar represents one calendar day across all production components.</p>
          <div className="mt-8 flex h-16 items-end gap-1">
            {days.map((day) => (
              <span key={day} title={`Day ${day + 1}`} className={`h-full flex-1 rounded-sm ${day === 42 || day === 61 ? "bg-amber-400" : "bg-emerald-400"}`} />
            ))}
          </div>
          <div className="mt-3 flex justify-between text-xs text-ink-500">
            <span>90 days ago</span>
            <span>Today</span>
          </div>
          <h3 className="mt-16 text-2xl font-semibold tracking-tight text-ink-900">Coverage by country.</h3>
          <p className="mt-2 text-ink-600">Production regions where ImaraPay is licensed and live.</p>
          <ul className="mt-6 flex flex-wrap gap-3">
            {regions.map(([code, name]) => (
              <li key={code} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm font-medium text-ink-800 ring-1 ring-ink-100">
                <span className="font-mono text-xs text-brand-700">{code}</span>
                {name}
              </li>
            ))}
          </ul>
        </Container>
      </section>
      <section className="border-t border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">Recent incidents and post-mortems.</h2>
          <p className="mt-3 text-ink-600">We publish every incident — including drills — with timelines and remediation.</p>
          <ul className="mt-8 space-y-4">
            {incidents.map(([when, title, body]) => (
              <li key={title} className="rounded-2xl border border-ink-100 bg-white p-6">
                <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase">{when} · Resolved</p>
                <h3 className="mt-2 font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-14 grid gap-8 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-ink-900">Get notified the moment something changes.</h2>
              <p className="mt-3 text-ink-600">Subscribe by email, Slack, or webhook. We send updates when we investigate, mitigate, and resolve — not just when it’s over.</p>
              <ul className="mt-5 space-y-2 text-sm text-ink-700">
                {["Per-component subscriptions", "Signed webhooks with retry", "Public RSS & Atom feed"].map((item) => (
                  <li key={item} className="flex gap-2">
                    <CheckIcon className="mt-0.5 h-4 w-4 text-brand-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-ink-100 bg-white p-6">
              <p className="text-sm font-medium text-ink-800">Email address</p>
              <div className="mt-3">
                <StatusSubscribe />
              </div>
              <p className="mt-4 text-xs text-ink-500">Or grab the RSS feed · Atom · webhook.</p>
            </div>
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
