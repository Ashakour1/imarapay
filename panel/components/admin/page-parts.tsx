"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Alert, Button, type Tone } from "@/components/ui";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** "← All merchants" at the top of a page. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 transition-colors hover:text-ink-900">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
      {children}
    </Link>
  );
}

/**
 * A whole page for one form: back link, title, its sections one under another,
 * and a Save / Cancel bar that stays at the bottom of the screen.
 * `onSubmit` gets the form data; throw an Error to show its message at the top.
 */
export function FormPage({
  back,
  title,
  description,
  submitLabel,
  danger = false,
  children,
  onSubmit,
}: {
  back: { href: string; label: string };
  title: string;
  description?: ReactNode;
  submitLabel: string;
  danger?: boolean;
  children: ReactNode;
  onSubmit: (form: FormData) => Promise<void>;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(new FormData(e.currentTarget));
    } catch (err) {
      setError((err as Error).message);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <BackLink href={back.href}>{back.label}</BackLink>
      <header className="border-b border-ink-100 pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-sm text-ink-500">{description}</p> : null}
      </header>

      <form onSubmit={submit}>
        {error ? (
          <div className="pt-6">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        <div className="divide-y divide-ink-100">{children}</div>
        <div className="sticky bottom-4 z-10 mt-2 flex flex-col-reverse gap-2 rounded-2xl border border-ink-100 bg-white/95 p-3 shadow-xl shadow-ink-950/5 backdrop-blur sm:flex-row sm:items-center sm:justify-end">
          <Button type="button" variant="secondary" onClick={() => router.push(back.href)}>
            Cancel
          </Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} loading={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** One part of a form page: its title and help on the left, the fields in a card on the right. */
export function FormSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 py-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
        {description ? <p className="mt-1 text-sm leading-relaxed text-ink-500">{description}</p> : null}
      </div>
      <div className="grid content-start gap-5 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm shadow-ink-950/[0.02] sm:p-6">{children}</div>
    </section>
  );
}

/** Two fields side by side on wider screens. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

/** A multi-line text box that matches the other inputs. */
export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={4}
      {...props}
      className={cx(
        "w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none",
        props.className,
      )}
    />
  );
}

/** A choice between a few options shown as cards (e.g. Approve / Reject). */
export function ChoiceCards<T extends string>({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint: string; disabled?: boolean }[];
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <label
          key={o.value}
          className={cx(
            "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors",
            value === o.value ? "border-navy-600 bg-navy-50/50 ring-1 ring-navy-600" : "border-ink-200 hover:border-ink-300",
            o.disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} className="mt-0.5 accent-navy-700" />
          <span>
            <span className="block text-sm font-semibold text-ink-900">{o.label}</span>
            <span className="block text-sm text-ink-500">{o.hint}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

/**
 * Tabs kept in the address (?tab=users), so a refresh or a shared link opens the same tab.
 * Must be used inside a Suspense boundary (it reads the URL).
 */
export function useTab<T extends string>(tabs: readonly T[], fallback: T): [T, (t: T) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const current = params.get("tab") as T | null;
  const tab = current && tabs.includes(current) ? current : fallback;
  const setTab = (t: T) => {
    const next = new URLSearchParams(params.toString());
    if (t === fallback) next.delete("tab");
    else next.set("tab", t);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return [tab, setTab];
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; count?: number; dot?: boolean }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="mb-6 overflow-x-auto border-b border-ink-200">
      <nav className="-mb-px flex min-w-max gap-6" aria-label="Sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            aria-current={value === t.key ? "page" : undefined}
            className={cx(
              "flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors",
              value === t.key ? "border-navy-700 text-ink-900" : "border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-800",
            )}
          >
            {t.label}
            {t.count !== undefined ? <span className={cx("rounded-full px-1.5 text-[11px] tabular-nums", value === t.key ? "bg-navy-100 text-navy-800" : "bg-ink-100 text-ink-600")}>{t.count}</span> : null}
            {t.dot ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="needs attention" /> : null}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** "What needs attention": a short coloured box with a title, a line of help and an action. */
export function Callout({ tone = "blue", title, children, action }: { tone?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  const styles: Record<Tone, string> = {
    blue: "border-blue-200 bg-blue-50/70",
    amber: "border-amber-200 bg-amber-50/70",
    green: "border-brand-200 bg-brand-50/70",
    red: "border-red-200 bg-red-50/70",
    gray: "border-ink-200 bg-ink-50",
  };
  const dot: Record<Tone, string> = { blue: "bg-blue-500", amber: "bg-amber-500", green: "bg-brand-500", red: "bg-red-500", gray: "bg-ink-400" };
  return (
    <div className={cx("flex flex-wrap items-center gap-4 rounded-2xl border px-5 py-4", styles[tone])}>
      <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", dot[tone])} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-900">{title}</p>
        {children ? <p className="mt-0.5 text-sm text-ink-600">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Label / value rows inside a card. */
export function DetailList({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="divide-y divide-ink-100 px-5 text-sm sm:px-6">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-3">
          <dt className="shrink-0 text-ink-500">{k}</dt>
          <dd className="min-w-0 truncate text-right text-ink-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A small number with a label, for summary strips. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white px-4 py-3.5">
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink-900 tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-500">{hint}</p> : null}
    </div>
  );
}

/** A compact one-line stat tile: label and hint on the left, number on the right. Leave `value` undefined while loading. */
export function MiniStat({ label, value, hint, tone }: { label: string; value?: ReactNode; hint?: string; tone?: "red" | "amber" }) {
  return (
    <div className="flex items-baseline justify-between gap-2 rounded-xl border border-ink-100 bg-white px-3 py-2">
      <span className="min-w-0">
        <span className="block truncate text-xs text-ink-500">{label}</span>
        {hint ? <span className="block truncate text-[11px] text-ink-400">{hint}</span> : null}
      </span>
      {value === undefined || value === null ? (
        <span className="h-5 w-8 animate-pulse rounded bg-ink-100" aria-label="Loading" />
      ) : (
        <span className={cx("text-lg font-semibold tracking-tight tabular-nums", tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-ink-900")}>{value}</span>
      )}
    </div>
  );
}

/** A small pill toggle between a few options (Live / Test, 7d / 30d…). */
export function Segmented<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-ink-50 p-0.5 ring-1 ring-ink-100">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors",
            value === o.value ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-600 hover:text-ink-900",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A link styled as a button (for "Edit", "Add user"… that open a page). */
export function ButtonLink({ href, variant = "primary", size = "md", children }: { href: string; variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md"; children: ReactNode }) {
  const variants = {
    primary: "bg-navy-800 text-white hover:bg-navy-900",
    secondary: "bg-white text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50",
    danger: "bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50",
    ghost: "text-ink-700 hover:bg-ink-100",
  };
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
        variants[variant],
      )}
    >
      {children}
    </Link>
  );
}
