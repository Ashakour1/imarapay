"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CloseIcon, MenuIcon } from "./icons";
import { Logo } from "./logo";
import { Button } from "./ui";
import { DOCS_URL, SIGN_IN_URL, SIGN_UP_URL } from "@/lib/links";

const links = [
  { href: "/solutions", label: "Solutions" },
  { href: "/industries", label: "Industries" },
  { href: DOCS_URL, label: "Developers" },
  { href: "/pricing", label: "Pricing" },
  { href: "/security", label: "Security" },
  { href: "/about", label: "About" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-ink-100/80 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-6 lg:px-8">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-ink-900 ${active ? "text-ink-900" : "text-ink-600"}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <a href={SIGN_IN_URL} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:text-ink-900">
            Sign in
          </a>
          <Button href={SIGN_UP_URL}>Get started</Button>
        </div>
        <button
          type="button"
          aria-label="Toggle menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-700 hover:bg-ink-50 lg:hidden"
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>
      {open ? (
        <div className="border-t border-ink-100 bg-white px-6 py-4 lg:hidden">
          <nav className="flex flex-col">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-3 text-sm font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-ink-100 pt-4">
            <a href={SIGN_IN_URL} className="px-2 py-2 text-sm font-medium text-ink-700">
              Sign in
            </a>
            <Link href="/contact" onClick={() => setOpen(false)} className="px-2 py-2 text-sm font-medium text-ink-700">
              Talk to sales
            </Link>
            <Button href={SIGN_UP_URL}>Get started</Button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
