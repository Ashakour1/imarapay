import Link from "next/link";
import { brand } from "@/lib/brand";
import { DOCS_URL } from "@/lib/links";
import { Logo } from "./logo";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/solutions", label: "Solutions" },
      { href: "/industries", label: "Industries" },
      { href: "/pricing", label: "Pricing" },
      { href: "/security", label: "Security" },
    ],
  },
  {
    title: "Developers",
    links: [
      { href: DOCS_URL, label: "Documentation" },
      { href: `${DOCS_URL}/testing`, label: "Sandbox" },
      { href: `${DOCS_URL}/libraries`, label: "SDKs & libraries" },
      { href: "/developers/status", label: "API status" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/careers", label: "Careers" },
      { href: "/about#press", label: "Press" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/legal/compliance", label: "Compliance" },
      { href: "/legal/privacy", label: "Privacy policy" },
      { href: "/legal/terms", label: "Terms of service" },
      { href: "/legal/cookies", label: "Cookie policy" },
      { href: "/legal/acceptable-use", label: "Acceptable use" },
      { href: "/legal/dpa", label: "Data processing" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-ink-100 bg-ink-50/40">
      <div className="mx-auto w-full max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-6">
          <div className="col-span-2 max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-6 text-ink-600">
              The payment gateway built for East Africa. One API for mobile money, cards, and global payment rails.
            </p>
            <Link href="/developers/status" className="mt-6 inline-flex items-center gap-3 text-xs font-medium text-ink-500 transition-colors hover:text-ink-700">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-emerald-500/15" />
              All systems operational
            </Link>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-500">{column.title}</h4>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-ink-700 transition-colors hover:text-brand-700">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-ink-100 pt-8 sm:flex-row sm:items-center">
          <p className="text-xs text-ink-500">
            © 2026 {brand.legalName}. Licensed payment service provider in Kenya, Uganda, Tanzania, Rwanda, and Somalia.
          </p>
          <div className="flex items-center gap-4 text-xs text-ink-500">
            <span>PCI DSS Level 1</span>
            <span aria-hidden="true">·</span>
            <span>ISO 27001</span>
            <span aria-hidden="true">·</span>
            <span>SOC 2 Type II</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
