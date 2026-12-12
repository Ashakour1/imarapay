"use client";

import { useState } from "react";

/** Tabbed code samples with a copy button. */
export function CodeTabs({ title, samples }: { title?: string; samples: { label: string; code: string }[] }) {
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const current = samples[active];

  return (
    <div className="overflow-hidden rounded-2xl border border-ink-100 bg-ink-950 shadow-xl shadow-brand-900/10">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-2">
        <div className="flex min-w-0 overflow-x-auto" role="tablist" aria-label={title ?? "Code samples"}>
          {samples.map((s, i) => (
            <button
              key={s.label}
              role="tab"
              aria-selected={i === active}
              onClick={() => {
                setActive(i);
                setCopied(false);
              }}
              className={`shrink-0 border-b-2 px-3 py-3 font-mono text-xs font-medium transition-colors ${
                i === active ? "border-brand-400 text-white" : "border-transparent text-ink-400 hover:text-ink-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(current.code)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
          className="mr-1 shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-ink-300 hover:bg-white/10 hover:text-white"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-ink-200">
        <code>{current.code}</code>
      </pre>
    </div>
  );
}

/** Single code block (no tabs), same styling. */
export function CodeBlock({ label, code }: { label: string; code: string }) {
  return <CodeTabs samples={[{ label, code }]} />;
}
