"use client";

import { AdminProvider, STAFF_ROLES, can, useAdmin } from "@/lib/admin";
import { DashboardShell, icons, type NavGroup } from "@/components/dashboard-shell";
import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import { AlertsBell, SearchPalette } from "@/components/admin/top-bar";

function AdminFrame({ children }: { children: React.ReactNode }) {
  const { me, stats, signOut } = useAdmin();
  const nav: NavGroup[] = [
    { items: [{ href: "/admin/overview", label: "Overview", icon: icons.overview }] },
    {
      label: "Merchants",
      items: [
        { href: "/admin/review", label: "Review queue", icon: icons.queue, badge: stats?.awaitingReview || undefined },
        { href: "/admin/merchants", label: "All merchants", icon: icons.merchants },
        { href: "/admin/users", label: "Merchant users", icon: icons.users },
      ],
    },
    {
      label: "Payments",
      items: [
        { href: "/admin/transactions", label: "Transactions", icon: icons.transactions },
        { href: "/admin/gateways", label: "Gateways", icon: icons.gateways },
        { href: "/admin/gateways/health", label: "Gateway health", icon: icons.health },
        { href: "/admin/pricing", label: "Pricing", icon: icons.pricing },
        { href: "/admin/risk", label: "Risk", icon: icons.risk },
        { href: "/admin/blocklist", label: "Blocklist", icon: icons.block },
        ...(can(me.role, "finance")
          ? [
              { href: "/admin/payouts", label: "Payouts", icon: icons.payouts, badge: stats?.payoutsWaiting || undefined },
              { href: "/admin/approvals", label: "Approvals", icon: icons.approvals, badge: stats?.approvalsWaiting || undefined },
              { href: "/admin/reconciliation", label: "Reconciliation", icon: icons.recon },
              { href: "/admin/revenue", label: "Revenue", icon: icons.revenue },
            ]
          : []),
      ],
    },
    {
      label: "Platform",
      items: [
        { href: "/admin/messages", label: "Messages", icon: icons.messages, badge: stats?.newMessages || undefined },
        ...(me.role === "support" || me.role === "super_admin" ? [{ href: "/admin/emails", label: "Emails", icon: icons.mail }] : []),
        { href: "/admin/audit", label: "Audit log", icon: icons.audit },
        ...(can(me.role, "staff")
          ? [
              { href: "/admin/staff", label: "Staff", icon: icons.staff },
              { href: "/admin/settings", label: "Settings", icon: icons.settings },
            ]
          : []),
      ],
    },
  ];

  return (
    <DashboardShell
      nav={nav}
      homeHref="/admin/overview"
      tag="Admin"
      user={{ name: me.fullName, detail: STAFF_ROLES[me.role].label }}
      onSignOut={signOut}
      fluid
      topbar={
        <div className="flex items-center gap-2">
          <SearchPalette />
          <AlertsBell />
        </div>
      }
    >
      {children}
    </DashboardShell>
  );
}

export default function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminProvider fallback={<Spinner />}>
      <AdminFrame>
        {/* Pages read the address (ids, ?tab=); Suspense lets them load on the client. */}
        <Suspense fallback={<Spinner />}>{children}</Suspense>
      </AdminFrame>
    </AdminProvider>
  );
}
