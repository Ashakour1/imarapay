"use client";

import type { ReactNode } from "react";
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

  const nav: NavGroup[] = [
    { items: [{ href: "/overview", label: "Overview", icon: icons.overview }] },
    {
      label: "Payments",
      items: [
        { href: "/transactions", label: "Transactions", icon: icons.transactions },
        { href: "/payment-links", label: "Payment links", icon: icons.links },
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
      user={{ name: me.user.fullName, detail: ROLES[me.user.role].label }}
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
        mode === "test" ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            You&apos;re viewing test data. No real money moves in test mode.
          </div>
        ) : null
      }
    >
      {children}
    </DashboardShell>
  );
}
