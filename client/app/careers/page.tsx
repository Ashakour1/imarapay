import type { Metadata } from "next";
import { CtaBand } from "@/components/cta";
import { RoleList } from "@/components/role-list";
import { Container, PageHero } from "@/components/ui";

export const metadata: Metadata = { title: "Careers" };

const principles = [
  ["Bias to ship", "Small teams, short cycles, real customers. We'd rather ship a working thing this week than a perfect thing next quarter."],
  ["Owners, not employees", "Everyone has equity. Everyone gets context. Everyone is expected to push back on bad decisions."],
  ["Boring where it matters", "Money flows are not a place for cleverness. We obsess over reliability, observability, and reversibility."],
  ["Local-first, global-grade", "We hire in the markets we serve and hold ourselves to the standard of the best processors anywhere."],
];

const benefits = [
  ["Competitive pay & equity", "Top-of-band salaries benchmarked across East Africa, plus meaningful equity from day one."],
  ["Flexible work", "Offices in Nairobi and Mogadishu, or remote across Africa with quarterly off-sites."],
  ["Health & family", "Comprehensive health cover for you and your family, plus generous parental leave."],
  ["Learning budget", "An annual budget for books, courses, and conferences — grow your craft on us."],
  ["Best-in-class kit", "Modern laptop, monitor, and a home-office stipend so you can do your best work."],
  ["Visit the region", "Travel budget to spend time with merchants, telcos, and teammates across the markets we serve."],
];

const steps = [
  ["01", "Intro chat", "A 30-minute conversation with a recruiter to understand what you're looking for and tell you about us."],
  ["02", "Craft interview", "A focused conversation with someone on the team you'd join — code, design, or operating depending on the role."],
  ["03", "Take-home or pairing", "A scoped, paid take-home — or a live pairing session if you prefer. We respect your time."],
  ["04", "Team & values", "Meet 2–3 people you'd work with daily, plus a founder. We answer every question you have."],
  ["05", "Offer", "Offers go out within 48 hours of the final round. We share the band openly and explain how we got there."],
];

export default function CareersPage() {
  return (
    <>
      <PageHero
        eyebrow="Careers"
        title="Build the payments backbone of East Africa."
        description="We're a small, ambitious team shipping infrastructure that millions of businesses and consumers rely on. If you want to do the best work of your career — close to real customers — read on."
      />
      <section className="pb-16">
        <Container>
          <p className="text-sm font-semibold text-brand-700">Our story · How we work</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink-900">Five principles. No surprises.</h2>
          <p className="mt-3 text-ink-600">These are not posters in our office. They&apos;re how we hire, decide, and ship.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {principles.map(([title, body]) => (
              <article key={title} className="rounded-2xl border border-ink-100 p-6">
                <h3 className="font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>
      <section className="border-y border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Benefits</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900">The basics, done well.</h2>
          <p className="mt-4 max-w-2xl text-lg text-ink-600">We pay people fairly, take their wellbeing seriously, and give them the tools to do great work.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map(([title, body]) => (
              <article key={title} className="rounded-2xl border border-ink-100 bg-white p-6">
                <h3 className="font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>
      <section className="py-20 sm:py-24">
        <Container>
          <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Open roles</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900">Join us.</h2>
          <p className="mt-4 max-w-2xl text-lg text-ink-600">We&apos;re hiring across engineering, product, risk, sales, and operations. Don&apos;t see your role? Tell us anyway.</p>
          <div className="mt-10">
            <RoleList />
          </div>
        </Container>
      </section>
      <section className="border-t border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Hiring process</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900">Honest, structured, and fast.</h2>
          <p className="mt-4 max-w-2xl text-lg text-ink-600">Most candidates go from first chat to offer in under three weeks. We share decisions in writing and we don&apos;t ghost.</p>
          <ol className="mt-10 grid gap-4 lg:grid-cols-5">
            {steps.map(([step, title, body]) => (
              <li key={step} className="rounded-2xl border border-ink-100 bg-white p-5">
                <p className="font-mono text-xs font-semibold text-brand-600">STEP {step}</p>
                <h3 className="mt-3 font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-600">{body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>
      <section className="py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">We hire on merit, contribution, and character.</h2>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-ink-600">
            ImaraPay is an equal-opportunity employer. We do not discriminate on the basis of clan, gender, religion, disability, or any other protected status — and we make our hiring process accessible. If you need an accommodation, tell us and we&apos;ll make it happen.
          </p>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
