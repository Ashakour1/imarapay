"use client";

import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useMode } from "@/lib/mode";
import { ROLES } from "@/lib/format";
import { DashboardShell, icons, type NavGroup } from "./dashboard-shell";
import { Badge } from "./ui";

/** Merchant dashboard frame. */
export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useSession();
  const { mode, setMode } = useMode();
  const verified = me.merchant.kybStatus === "approved";
  const suspended = me.merchant.status === "suspended";
  const developer = me.user.role !== "viewer";
  const links = developer && me.merchant.integrations?.includes("payment_links"); // ImaraPay turns payment links on per business

  const nav: NavGroup[] = [
    { items: [{ href: "/overview", label: "Overview", icon: icons.overview }] },
    {
      label: "Payments",
      items: [
        { href: "/transactions", label: "Transactions", icon: icons.transactions },
        ...(links ? [{ href: "/payment-links", label: "Payment links", icon: icons.links }] : []),
        { href: "/balance", label: "Balance", icon: icons.payouts },
        { href: "/customers", label: "Customers", icon: icons.customers },
        { href: "/reports", label: "Reports", icon: icons.reports },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/business", label: "Business", icon: icons.business },
        { href: "/verification", label: "Verification", icon: icons.verification },
        { href: "/payout-accounts", label: "Payout accounts", icon: icons.payouts },
        { href: "/team", label: "Team", icon: icons.team },
      ],
    },
    ...(developer ? [{ label: "Developers", items: [{ href: "/api-keys", label: "API keys", icon: icons.keys }, { href: "/webhooks", label: "Webhooks", icon: icons.webhooks }] }] : []),
  ];

  return (
    <DashboardShell
      theme="light"
      nav={nav}
      homeHref="/overview"
      workspace={{
        name: me.merchant.tradingName || me.merchant.legalName,
        detail: suspended ? "Suspended" : verified ? "Verified business" : "Not verified yet",
        tone: suspended ? "red" : verified ? "green" : "amber",
      }}
      user={{ name: me.user.fullName, detail: ROLES[me.user.role].label, href: "/profile" }}
      onSignOut={signOut}
      topbar={
        <div className="flex items-center gap-3">
          {suspended ? <Badge tone="red">Account suspended</Badge> : null}
          <div role="radiogroup" aria-label="Data mode" className="flex rounded-lg bg-ink-100 p-0.5 text-xs font-semibold">
            {(["test", "live"] as const).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  mode === m ? (m === "test" ? "bg-amber-400 text-ink-950 shadow-sm" : "bg-white text-navy-900 shadow-sm") : "text-ink-500 hover:text-ink-800"
                }`}
              >
                {m === "test" ? "Test data" : "Live data"}
              </button>
            ))}
          </div>
        </div>
      }
      banner={
        <>
          {me.notices.maintenance ? (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-medium text-red-900">
              {me.notices.maintenanceMessage || "ImaraPay is doing maintenance. You can look around, but changes are paused for a short while."} Payments keep working.
            </div>
          ) : null}
          {me.notices.announcement ? (
            <div className={`border-b px-4 py-2.5 text-center text-sm font-medium ${me.notices.tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-navy-100 bg-navy-50 text-navy-900"}`}>
              {me.notices.announcement}
            </div>
          ) : null}
          {!me.user.emailVerified ? <ConfirmEmailBanner email={me.user.email} /> : null}
          {mode === "test" ? (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
              You&apos;re viewing test data. No real money moves in test mode.
            </div>
          ) : null}
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}

/** Until the email is confirmed: a reminder with a button to send the link again. */
function ConfirmEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | string>("idle");
  const send = () => {
    setState("sending");
    api("/profile/verify-email", { method: "POST", body: {} })
      .then(() => setState("sent"))
      .catch((e) => setState((e as Error).message));
  };
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-navy-100 bg-navy-50 px-4 py-2.5 text-center text-sm text-navy-900">
      <span>
        Confirm your email: we sent a link to <strong className="font-semibold">{email}</strong>. You need it to submit your business for verification.
      </span>
      {state === "sent" ? (
        <span className="font-semibold text-brand-700">New link sent.</span>
      ) : (
        <button onClick={send} disabled={state === "sending"} className="font-semibold text-navy-700 underline underline-offset-2 hover:text-navy-950 disabled:opacity-50">
          {state === "sending" ? "Sending…" : "Send it again"}
        </button>
      )}
      {state !== "idle" && state !== "sending" && state !== "sent" ? <span className="text-red-700">{state}</span> : null}
    </div>
  );
}
