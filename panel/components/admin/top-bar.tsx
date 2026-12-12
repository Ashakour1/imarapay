"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { adminApi } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { Icon, icons } from "@/components/dashboard-shell";

type Result = { type: "business" | "payment" | "payout" | "person"; id: string; title: string; detail: string; href: string };
type Alert = { id: string; tone: "red" | "amber" | "blue" | "gray"; title: string; body: string; href: string; at: string | null };

const TYPE_LABEL: Record<Result["type"], string> = { business: "Business", payment: "Payment", payout: "Payout", person: "Person" };

/** The search box in the admin top bar. Ctrl+K (or ⌘K) opens it from anywhere. */
export function SearchPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  // Search as they type, a moment after the last key.
  useEffect(() => {
    if (q.trim().length < 2) return;
    const timer = setTimeout(() => {
      adminApi<{ results: Result[] }>(`/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => {
          setResults(r.results);
          setActive(0);
        })
        .catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  const close = () => {
    setOpen(false);
    setQ("");
    setResults(null);
  };
  const go = (r: Result) => {
    close();
    router.push(r.href);
  };
  const shown = q.trim().length < 2 ? null : results;

  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-9 items-center gap-2 rounded-lg bg-ink-50 px-3 text-sm text-ink-500 ring-1 ring-ink-200 hover:bg-ink-100 hover:text-ink-700 sm:w-72">
        <Icon d={icons.search} className="h-4 w-4" />
        <span className="hidden flex-1 text-left sm:block">Search everything…</span>
        <kbd className="hidden rounded bg-white px-1.5 py-0.5 font-sans text-[11px] text-ink-400 ring-1 ring-ink-200 sm:block">Ctrl K</kbd>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/40 px-4 pt-[12vh]" onMouseDown={close}>
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-ink-200" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-ink-100 px-4">
              <Icon d={icons.search} className="h-5 w-5 text-ink-400" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  if (!shown?.length) return;
                  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
                  if (step) {
                    e.preventDefault();
                    setActive((active + step + shown.length) % shown.length);
                  }
                  if (e.key === "Enter") go(shown[active]);
                }}
                placeholder="Business, payment ID, order reference, phone, email…"
                className="h-14 flex-1 bg-transparent text-[15px] text-ink-900 placeholder:text-ink-400 focus:outline-none"
                aria-label="Search"
              />
              <kbd className="rounded bg-ink-50 px-1.5 py-0.5 text-[11px] text-ink-400 ring-1 ring-ink-200">Esc</kbd>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {!shown ? (
                <p className="px-3 py-6 text-center text-sm text-ink-500">Type at least 2 characters. Phone numbers work with the country code, like +252 61 555 1234.</p>
              ) : shown.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-ink-500">Nothing found for “{q.trim()}”.</p>
              ) : (
                <ul>
                  {shown.map((r, i) => (
                    <li key={`${r.type}:${r.id}`}>
                      <button onMouseEnter={() => setActive(i)} onClick={() => go(r)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${i === active ? "bg-navy-50" : ""}`}>
                        <span className="w-[68px] shrink-0 text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{TYPE_LABEL[r.type]}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink-900">{r.title}</span>
                          <span className="block truncate text-xs text-ink-500">{r.detail}</span>
                        </span>
                        {i === active ? <span className="text-xs text-ink-400">↵</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

const DOT: Record<Alert["tone"], string> = { red: "bg-red-500", amber: "bg-amber-400", blue: "bg-navy-500", gray: "bg-ink-300" };

/** The bell: what needs someone with this role. Checks again every minute. */
export function AlertsBell() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () =>
      adminApi<{ alerts: Alert[] }>("/alerts")
        .then((r) => setAlerts(r.alerts))
        .catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const urgent = alerts.some((a) => a.tone === "red");
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-label={`Alerts (${alerts.length})`} className="relative grid h-9 w-9 place-items-center rounded-lg text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50">
        <Icon d={icons.bell} className="h-[18px] w-[18px]" />
        {alerts.length ? <span className={`absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-white ${urgent ? "bg-red-500" : "bg-amber-500"}`}>{alerts.length}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-ink-200">
          <p className="border-b border-ink-100 px-4 py-3 text-sm font-semibold text-ink-900">Needs attention</p>
          {alerts.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-500">All clear. Nothing is waiting for you.</p>
          ) : (
            <ul className="max-h-[420px] divide-y divide-ink-100 overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-ink-50">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[a.tone]}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink-900">{a.title}</span>
                      <span className="block text-xs text-ink-500">
                        {a.body}
                        {a.at ? ` · since ${timeAgo(a.at)}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
