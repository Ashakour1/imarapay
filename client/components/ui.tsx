import Link from "next/link";
import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-6 lg:px-8 ${className}`}>{children}</div>;
}

/** The small label above a heading ("How we work"): plain green uppercase text. */
export function Badge({ children }: { children: ReactNode; center?: boolean; dot?: boolean }) {
  return <span className="inline-block text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{children}</span>;
}

const buttonSizes = {
  sm: "h-10 px-5 text-sm",
  md: "h-12 px-6 text-[15px]",
} as const;

const buttonVariants = {
  primary: "bg-brand-600 text-white shadow-sm shadow-brand-700/20 hover:bg-brand-700 active:bg-brand-800",
  secondary: "bg-white text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50 hover:ring-ink-300",
  white: "bg-white text-brand-800 shadow-md hover:bg-brand-50",
  ghost: "bg-white/10 text-white ring-1 ring-white/30 hover:bg-white/15 hover:ring-white/40",
} as const;

export function Button({
  href,
  children,
  variant = "primary",
  size = "sm",
  className = "",
  type = "button",
  disabled = false,
}: {
  href?: string;
  children: ReactNode;
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  const classNames = `inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 ${buttonSizes[size]} ${buttonVariants[variant]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={classNames}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classNames} disabled={disabled}>
      {children}
    </button>
  );
}

export function SectionIntro({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl text-left"}>
      <Badge center={align === "center"}>{eyebrow}</Badge>
      <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">{title}</h2>
      {description ? <p className="mt-5 text-balance text-lg leading-8 text-ink-600">{description}</p> : null}
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]"
      />
      <Container className="relative pt-16 pb-16 sm:pt-24 sm:pb-20">
        <Badge dot>{eyebrow}</Badge>
        <h1 className="mt-6 max-w-3xl text-balance text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl lg:leading-[1.08]">
          {title}
        </h1>
        <p className="mt-6 max-w-2xl text-balance text-lg leading-8 text-ink-600 sm:text-xl">{description}</p>
        {children ? <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div> : null}
      </Container>
    </section>
  );
}

export function FeatureCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="group relative rounded-2xl border border-ink-100 bg-white p-6 transition-all hover:border-brand-200 hover:shadow-lg hover:shadow-brand-900/5">
      <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors group-hover:bg-brand-100">
        {icon}
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink-900">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-ink-600">{children}</p>
    </div>
  );
}
