"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  badge?: number;
};
export type NavGroup = { label?: string; items: NavItem[] };

export const icons = {
  users:
    "M17 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 5 18.5V20M11 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8 9v-1a3 3 0 0 0-2-2.8",
  customers: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
  reports: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  mail: "M3 6h18v12H3V6Zm0 0 9 7 9-7",
  risk: "M12 3 2 20h20L12 3Zm0 6v5m0 3h.01",
  recon:
    "M8 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h3M16 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M9 12l2 2 4-4",
  overview: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
  business:
    "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10M8 7h3M8 11h3M8 15h3M2 21h20",
  verification:
    "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3ZM9 12l2 2 4-4",
  keys: "M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7Zm1 3h.01",
  team: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8",
  payouts: "M3 10h18M5 10V8l7-4 7 4v2M6 10v8M10 10v8M14 10v8M18 10v8M3 20h18",
  transactions: "M7 7h13l-3-3M17 17H4l3 3",
  queue: "M9 5h10M9 12h10M9 19h10M4.5 5h.01M4.5 12h.01M4.5 19h.01",
  merchants: "M3 9 5 4h14l2 5M3 9h18M3 9v11h18V9M9 20v-6h6v6",
  staff:
    "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-3.5 8a3.5 3.5 0 0 1 7 0",
  audit:
    "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h4",
  docs: "M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2V5Zm4 2h6M8 11h6",
  gateways: "M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M11 16v4",
  revenue: "M4 19V5M4 19h16M8 15l3-4 3 2 5-6",
  pricing: "M20 12 12 20l-8-8V4h8l8 8ZM8.5 8.5h.01",
  messages: "M4 5h16v11H8l-4 4V5Zm4 5h8M8 8h5",
  links:
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3c0-.4 0-.8-.1-1.2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.3 7.3 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.3 7.3 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  webhooks:
    "M9 7a3 3 0 1 1 4.5 2.6L16 14M7.5 17a3 3 0 1 1-1-5.8L9 7M14 17h5.5a3 3 0 1 1-2.6 4.5",
  health: "M3 12h4l3-8 4 16 3-8h4",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8",
  approvals: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.3-4.3",
  bell: "M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16l-2-2ZM10 21h4",
};

export function Icon({
  d,
  className = "h-[18px] w-[18px]",
}: {
  d: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const themes = {
  dark: {
    aside: "bg-gradient-to-b from-navy-950 to-ink-950 text-ink-300",
    logo: "/logo-dark.png",
    card: "bg-white/[0.04] ring-1 ring-white/[0.07]",
    avatar: "bg-brand-600 text-white",
    name: "text-white",
    detail: "text-ink-400",
    group: "text-ink-500/80",
    item: "text-ink-300 hover:bg-white/[0.05] hover:text-white",
    itemActive: "bg-white/[0.08] text-white",
    icon: "text-ink-500 group-hover:text-ink-200",
    iconActive: "text-brand-400",
    footer: "border-white/[0.06]",
    userAvatar: "bg-gradient-to-br from-brand-400 to-brand-700 text-white",
    signOut: "text-ink-400 hover:bg-white/10 hover:text-white",
    bar: "before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-brand-400",
    tag: "bg-brand-400/10 text-brand-300 ring-brand-400/25",
    user: "bg-white/[0.04] ring-1 ring-white/[0.06]",
  },
  light: {
    aside: "bg-white text-ink-600 border-r border-ink-100",
    logo: "/logo.png",
    card: "bg-ink-50 ring-1 ring-ink-100",
    avatar: "bg-navy-800 text-white",
    name: "text-ink-900",
    detail: "text-ink-500",
    group: "text-ink-400",
    item: "hover:bg-ink-50 hover:text-ink-900",
    itemActive: "bg-navy-50 text-navy-900 font-semibold",
    icon: "text-ink-400 group-hover:text-ink-600",
    iconActive: "text-brand-600",
    footer: "border-ink-100",
    userAvatar: "bg-navy-100 text-navy-800",
    signOut: "text-ink-400 hover:bg-ink-100 hover:text-ink-900",
    bar: "before:absolute before:inset-y-1.5 before:-left-3 before:w-1 before:rounded-r-full before:bg-brand-500",
    tag: "bg-amber-400/15 text-amber-700 ring-amber-400/30",
    user: "",
  },
} as const;

export function DashboardShell({
  theme = "dark",
  nav,
  homeHref,
  tag,
  workspace,
  user,
  onSignOut,
  topbar,
  banner,
  fluid = false,
  children,
}: {
  theme?: keyof typeof themes;
  nav: NavGroup[];
  homeHref: string;
  tag?: string;
  /** The business the dashboard belongs to. Left out in the staff console. */
  workspace?: {
    name: string;
    detail: string;
    tone?: "green" | "amber" | "red";
  };
  /** href: where the name in the sidebar leads, e.g. the profile page. */
  user: { name: string; detail: string; href?: string };
  onSignOut: () => void;
  topbar?: ReactNode;
  banner?: ReactNode;
  /** Use the full width with tight padding (staff console) instead of a centred column. */
  fluid?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const all = nav.flatMap((g) => g.items);
  const current = all
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const t = themes[theme];
  const dot = {
    green: "bg-brand-400",
    amber: "bg-amber-400",
    red: "bg-red-400",
  }[workspace?.tone ?? "amber"];

  const sidebar = (
    <div className={`flex h-full flex-col ${t.aside}`}>
      <div className="flex h-16 items-center gap-2.5 px-5">
        <Link
          href={homeHref}
          aria-label="ImaraPay home"
          className="flex items-center"
        >
          <Image
            src={t.logo}
            alt="imaraPay"
            width={784}
            height={172}
            className="h-7 w-auto"
            style={{ width: "auto" }}
            priority
          />
        </Link>
        {tag ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ring-1 ${t.tag}`}
          >
            {tag}
          </span>
        ) : null}
      </div>

      {workspace ? (
        <div
          className={`mx-3 mb-5 flex items-center gap-3 rounded-xl px-3 py-2.5 ${t.card}`}
        >
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-semibold ${t.avatar}`}
          >
            {initials(workspace.name)}
          </span>
          <span className="min-w-0">
            <span className={`block truncate text-sm font-semibold ${t.name}`}>
              {workspace.name}
            </span>
            <span className={`flex items-center gap-1.5 text-xs ${t.detail}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
              {workspace.detail}
            </span>
          </span>
        </div>
      ) : (
        <div className="mb-2" />
      )}

      <nav className="grid gap-5 overflow-y-auto px-3 pb-4" aria-label="Main">
        {nav.map((group, gi) => (
          <div key={gi} className="grid gap-0.5">
            {group.label ? (
              <p
                className={`mb-1 px-3 text-[11px] font-semibold tracking-wider uppercase ${t.group}`}
              >
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const active = current?.href === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active ? `${t.itemActive} ${t.bar}` : t.item
                  }`}
                >
                  <span className={active ? t.iconActive : t.icon}>
                    <Icon d={item.icon} />
                  </span>
                  <span className="flex-1">{item.label}</span>
                  {item.badge ? (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-ink-950 tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={`mt-auto border-t p-3 ${t.footer}`}>
        <div
          className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 ${t.user}`}
        >
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${t.userAvatar}`}
          >
            {initials(user.name)}
          </span>
          {user.href ? (
            <Link href={user.href} onClick={() => setOpen(false)} className="min-w-0 flex-1 rounded-md hover:opacity-80" title="Your profile">
              <span className={`block truncate text-sm font-medium ${t.name}`}>{user.name}</span>
              <span className={`block truncate text-xs ${t.detail}`}>{user.detail}</span>
            </Link>
          ) : (
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-medium ${t.name}`}>{user.name}</span>
              <span className={`block truncate text-xs ${t.detail}`}>{user.detail}</span>
            </span>
          )}
          <button
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className={`rounded-md p-1.5 ${t.signOut}`}
          >
            <Icon
              d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"
              className="h-4 w-4"
            />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-screen lg:pl-64 ${theme === "light" ? "bg-white" : "bg-ink-50"}`}
    >
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebar}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-ink-950/50"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-100 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
        <button
          onClick={() => setOpen(true)}
          className="-ml-1 rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden"
          aria-label="Open menu"
        >
          <Icon d="M4 7h16M4 12h16M4 17h16" className="h-5 w-5" />
        </button>
        <p className="truncate text-sm font-semibold text-ink-900">
          {current?.label ?? ""}
        </p>
        <div className="flex-1" />
        {topbar}
      </header>

      {banner}
      <main
        className={
          fluid
            ? "w-full px-4 py-6 sm:px-6 lg:px-8"
            : "mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
        }
      >
        {children}
      </main>
    </div>
  );
}
