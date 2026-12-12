import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";
import { Container, PageHero } from "@/components/ui";
import { mail } from "@/lib/brand";

export const metadata: Metadata = { title: "Contact" };

const channels = [
  ["Sales", "Plans, pricing, and onboarding for your team.", mail("sales")],
  ["Support", "Already a customer? We respond 24/7.", mail("support")],
  ["Partnerships", "Banks, telcos, and platform integrations.", mail("partners")],
  ["Security", "Vulnerability disclosure and security questions.", mail("security")],
];

const offices = [
  ["Kenya · HQ", "Nairobi", "Westlands Business Park, 5th Floor"],
  ["Uganda", "Kampala", "Kololo Business Centre"],
  ["Tanzania", "Dar es Salaam", "Masaki Plaza, Msasani"],
  ["Somalia", "Mogadishu", "Maka Al-Mukarama Road, KM4"],
];

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Let’s talk about payments."
        description="Whether you’re evaluating ImaraPay or already shipping with us, our team is here to help. Pick the channel that fits, or send us a message and we’ll route it to the right person."
      />
      <section className="pb-20 sm:pb-24">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              {channels.map(([title, body, email]) => (
                <a key={title} href={`mailto:${email}`} className="rounded-2xl border border-ink-100 bg-white p-5 transition-all hover:border-brand-200 hover:shadow-lg hover:shadow-brand-900/5">
                  <p className="font-semibold text-ink-900">{title}</p>
                  <p className="mt-1 text-sm text-ink-600">{body}</p>
                  <p className="mt-3 font-mono text-sm text-brand-700">{email}</p>
                </a>
              ))}
            </div>
            <div className="lg:col-span-7">
              <ContactForm />
            </div>
          </div>
        </Container>
      </section>
      <section className="border-t border-ink-100 bg-ink-50/40 py-20 sm:py-24">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight text-ink-900">Come say hello.</h2>
          <p className="mt-4 max-w-2xl text-lg text-ink-600">We’re on the ground in four East African capitals — and remote across the rest.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {offices.map(([region, city, address]) => (
              <div key={region} className="rounded-2xl border border-ink-100 bg-white p-5">
                <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">{region}</p>
                <p className="mt-3 font-semibold text-ink-900">{city}</p>
                <p className="mt-1 text-sm text-ink-600">{address}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
