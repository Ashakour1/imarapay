"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Group = { group: string; pages: { href: string; title: string }[] };

/** The page list: a column on computers, a "Menu" button on phones. */
export const Sidebar = ({ groups }: { groups: Group[] }) => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = groups.flatMap((g) => g.pages).find((p) => p.href === pathname);

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full bg-ink-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg lg:hidden"
        aria-expanded={open}
      >
        {open ? "Close" : (current?.title ?? "Menu")}
      </button>
      <aside
        className={`${open ? "fixed inset-x-0 top-16 bottom-0 z-30 block bg-white" : "hidden"} overflow-y-auto border-r border-ink-100 px-4 py-8 lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:w-64 lg:shrink-0`}
      >
        <nav className="grid gap-7">
          {groups.map(({ group, pages }) => (
            <div key={group}>
              <p className="mb-2 px-3 text-xs font-semibold tracking-wider text-ink-400 uppercase">{group}</p>
              <ul className="grid gap-0.5">
                {pages.map((page) => {
                  const active = page.href === pathname;
                  return (
                    <li key={page.href}>
                      <Link
                        href={page.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`block rounded-lg px-3 py-1.5 text-sm ${active ? "bg-brand-50 font-medium text-brand-800" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900"}`}
                      >
                        {page.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
};
