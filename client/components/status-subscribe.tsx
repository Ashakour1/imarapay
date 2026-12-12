"use client";

import { FormEvent, useState } from "react";
import { Button } from "./ui";

export function StatusSubscribe() {
  const [done, setDone] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDone(true);
  }

  if (done) {
    return <p className="text-sm font-medium text-emerald-700">You&apos;re subscribed. We&apos;ll email you when a component changes state.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
      <label className="sr-only" htmlFor="status-email">Email address</label>
      <input id="status-email" required type="email" placeholder="you@company.com" className="h-12 flex-1 rounded-full border border-ink-200 bg-white px-5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20" />
      <Button type="submit">Subscribe</Button>
    </form>
  );
}
