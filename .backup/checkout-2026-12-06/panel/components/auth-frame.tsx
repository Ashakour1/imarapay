import Image from "next/image";
import type { ReactNode } from "react";

const points = [
  "One verification for every payment operator",
  "Test keys straight away, live keys after review",
  "Payouts to your bank or mobile wallet",
];

export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <div className="hidden flex-col bg-navy-900 p-12 text-white lg:flex">
        <Image src="/logo-dark.png" alt="imaraPay" width={784} height={172} className="h-8 w-auto self-start" style={{ width: "auto" }} />
        <div className="flex flex-1 items-center">
          <div className="max-w-md">
            <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">
              Accept every payment method in East Africa with one integration.
            </p>
            <ul className="mt-8 grid gap-3 text-sm text-navy-200">
              {points.map((p) => (
                <li key={p} className="flex gap-3">
                  <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m4 12 5 5 11-11" />
                  </svg>
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Image src="/logo.png" alt="imaraPay" width={784} height={172} className="mb-10 h-7 w-auto lg:hidden" style={{ width: "auto" }} />
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-sm text-ink-500">{footer}</p>
        </div>
      </div>
    </div>
  );
}
