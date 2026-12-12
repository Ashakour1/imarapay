import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { JetBrains_Mono, Poppins } from "next/font/google";
import { Sidebar } from "@/components/sidebar";
import { DASHBOARD_URL, PAGES, SITE_URL } from "@/lib/docs";
import "./globals.css";

const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "ImaraPay Docs", template: "%s · ImaraPay Docs" },
  description: "Accept mobile money payments with the ImaraPay API: payment prompts, hosted checkout, transactions and webhooks.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const groups = [...new Set(PAGES.map((p) => p.group))].map((group) => ({
    group,
    pages: PAGES.filter((p) => p.group === group).map(({ slug, title }) => ({ href: slug === "index" ? "/" : `/${slug}`, title })),
  }));

  return (
    <html lang="en" className={`${poppins.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="min-h-full bg-white text-ink-900">
        <header className="sticky top-0 z-30 border-b border-ink-100 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <Image src="/logo.png" alt="imaraPay" width={784} height={172} className="h-6 w-auto" style={{ width: "auto" }} priority />
              <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">Docs</span>
            </Link>
            <nav className="ml-auto flex items-center gap-1 text-sm">
              <a href={SITE_URL} className="hidden rounded-lg px-3 py-2 text-ink-600 hover:bg-ink-50 hover:text-ink-900 sm:block">
                Website
              </a>
              <a href={`${DASHBOARD_URL}/login`} className="hidden rounded-lg px-3 py-2 whitespace-nowrap text-ink-600 sm:block hover:bg-ink-50 hover:text-ink-900">
                Sign in
              </a>
              <a href={`${DASHBOARD_URL}/register`} className="rounded-lg bg-ink-900 px-3 py-2 font-medium whitespace-nowrap text-white hover:bg-ink-800">
                Get API keys
              </a>
            </nav>
          </div>
        </header>
        <div className="mx-auto flex max-w-[1400px]">
          <Sidebar groups={groups} />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
