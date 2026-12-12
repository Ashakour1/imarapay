"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { API_URL } from "@/lib/api";
import { useSession } from "@/lib/session";
import { BUSINESS_TYPES, COUNTRIES, canManage } from "@/lib/format";
import { Badge, type Tone } from "@/components/ui";
import { SalesSummary } from "@/components/sales-summary";

const status: Record<string, { text: string; tone: Tone; line: string }> = {
  not_started: { text: "Not verified", tone: "amber", line: "You're in test mode. Verify your business to take real payments." },
  submitted: { text: "In review", tone: "blue", line: "We're reviewing your documents. You can keep building with test keys." },
  approved: { text: "Verified", tone: "green", line: "Your business is verified. You can accept live payments." },
  rejected: { text: "Needs changes", tone: "red", line: "Some documents need changes. Check the Verification page." },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const icon = {
  key: "M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7Zm1 3h.01",
  bank: "M3 10h18M5 10V8l7-4 7 4v2M6 10v8M10 10v8M14 10v8M18 10v8M3 20h18",
  user: "M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9-2v6M22 11h-6",
  shield: "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3ZM9 12l2 2 4-4",
  building: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10M8 7h3M8 11h3M8 15h3M2 21h20",
};

function Svg({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function OverviewPage() {
  const { me } = useSession();
  const { merchant, counts, user } = me;
  const s = status[merchant.kybStatus];
  const verified = merchant.kybStatus === "approved";
  const manager = canManage(user.role);

  const steps = [
    { label: "Business details", done: Boolean(merchant.tradingName && merchant.website), href: "/business" },
    { label: "Verification", done: verified, pending: merchant.kybStatus === "submitted", href: "/verification" },
    { label: "Payout account", done: counts.payoutAccounts > 0, href: "/payout-accounts" },
    { label: "API key", done: counts.activeKeys > 0, href: "/api-keys" },
  ];
  const done = steps.filter((x) => x.done).length;
  const allDone = done === steps.length;

  const actions: { title: string; body: string; href: string; icon: string; show: boolean }[] = [
    {
      title: verified ? "Verification" : merchant.kybStatus === "submitted" ? "Check verification" : "Verify your business",
      body: verified ? "Your documents are approved." : merchant.kybStatus === "submitted" ? "We're reviewing your documents now." : "Upload your documents once for every operator.",
      href: "/verification",
      icon: icon.shield,
      show: true,
    },
    { title: "Get an API key", body: verified ? "Create a live key to take real payments." : "Start with a test key in the sandbox.", href: "/api-keys", icon: icon.key, show: user.role !== "viewer" },
    { title: "Add a payout account", body: "A bank account or mobile wallet for your money.", href: "/payout-accounts", icon: icon.bank, show: manager },
    { title: "Business details", body: "Name, registration number and website.", href: "/business", icon: icon.building, show: !manager },
  ];

  return (
    <div className="mx-auto grid max-w-5xl gap-10 py-2">
      {/* Greeting */}
      <header className="grid gap-3">
        <div>
        <Badge tone={s.tone}>
          <span className={`h-1.5 w-1.5 rounded-full ${{ green: "bg-brand-600", amber: "bg-amber-500", blue: "bg-blue-600", red: "bg-red-600", gray: "bg-ink-400" }[s.tone]}`} />
          {s.text}
        </Badge>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-navy-900 sm:text-4xl">
          {greeting()}, {user.fullName.split(" ")[0]}
        </h1>
        <p className="max-w-xl text-base text-ink-500">{s.line}</p>
      </header>

      <SalesSummary />

      {/* Quick actions */}
      <section aria-labelledby="actions" className="grid gap-4">
        <h2 id="actions" className="text-sm font-semibold text-ink-900">
          Quick actions
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {actions
            .filter((a) => a.show)
            .slice(0, 4)
            .map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="group flex items-center gap-4 rounded-2xl border border-ink-100 bg-white p-4 transition-colors hover:border-navy-200 hover:bg-navy-50/40"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-700 transition-colors group-hover:bg-navy-800 group-hover:text-white">
                  <Svg d={a.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink-900">{a.title}</span>
                  <span className="block text-sm text-ink-500">{a.body}</span>
                </span>
                <Svg d="m9 6 6 6-6 6" className="h-4 w-4 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-navy-700" />
              </Link>
            ))}
        </div>
      </section>

      {/* Setup */}
      {!allDone ? (
        <section aria-labelledby="setup" className="rounded-2xl border border-ink-100 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="setup" className="text-sm font-semibold text-ink-900">
                Set up your account
              </h2>
              <p className="mt-0.5 text-sm text-ink-500">
                {done} of {steps.length} done
              </p>
            </div>
            <p className="text-2xl font-semibold text-navy-900 tabular-nums">{Math.round((done / steps.length) * 100)}%</p>
          </div>

          <ol className="mt-5 grid grid-cols-5 gap-2" aria-label="Setup steps">
            {steps.map((step) => (
              <li key={step.label}>
                <Link href={step.href} className="group grid gap-2">
                  <span
                    className={`h-1.5 rounded-full ${step.done ? "bg-brand-500" : "pending" in step && step.pending ? "bg-blue-300" : "bg-ink-100 group-hover:bg-ink-200"}`}
                  />
                  <span className="flex items-center gap-1.5 text-xs">
                    <StepMark done={step.done} pending={"pending" in step && Boolean(step.pending)} />
                    <span className={`truncate ${step.done ? "text-ink-500" : "font-medium text-ink-800"}`}>{step.label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Details */}
      <section className="grid gap-4 sm:grid-cols-2">
        <InfoCard title="Your business">
          <Row k="Name" v={merchant.tradingName || merchant.legalName} />
          <Row k="Country" v={COUNTRIES[merchant.country] ?? merchant.country} />
          <Row k="Type" v={BUSINESS_TYPES[merchant.businessType]} />
          <Row k="Plan" v={merchant.tierName} />
        </InfoCard>
        <InfoCard title="Integration">
          <CopyRow label="API base URL" value={`${API_URL}/v1`} />
          <Row k="Active API keys" v={String(counts.activeKeys)} />
          <Row k="Users" v={String(counts.users)} />
        </InfoCard>
      </section>
    </div>
  );
}

function StepMark({ done, pending }: { done: boolean; pending: boolean }) {
  if (done)
    return (
      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-500 text-white">
        <Svg d="m5 12 4 4 10-10" className="h-2.5 w-2.5" />
      </span>
    );
  return <span className={`h-4 w-4 shrink-0 rounded-full border-[1.5px] ${pending ? "border-blue-400 bg-blue-50" : "border-ink-200"}`} />;
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink-900">{title}</h2>
      <dl className="grid gap-2.5 text-sm">{children}</dl>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-500">{k}</dt>
      <dd className="truncate text-right font-medium text-ink-900">{v}</dd>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1.5">
      <dt className="text-ink-500">{label}</dt>
      <dd className="flex items-center gap-2 rounded-lg bg-ink-50 py-1 pr-1 pl-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink-900">{value}</code>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(value)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
          className="rounded-md px-2 py-1 text-xs font-medium text-navy-700 hover:bg-white"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </dd>
    </div>
  );
}
