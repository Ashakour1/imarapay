"use client";

import { useState, type FormEvent } from "react";
import type { ApiKey } from "@/lib/types";
import { Alert, Button, Field, Input, Modal } from "@/components/ui";

// Used by the merchant's API keys page and by admin → Merchants → API keys.

/** The form to make a key. `create` sends it (the merchant's own API, or admin's). */
export function CreateKeyModal({
  open,
  verified,
  create,
  onClose,
  onCreated,
}: {
  open: boolean;
  verified: boolean;
  create: (body: { name: string; mode: "test" | "live" }) => Promise<ApiKey>;
  onClose: () => void;
  onCreated: (k: ApiKey) => void;
}) {
  const [mode, setMode] = useState<"test" | "live">("test");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") || "Default key");
    setBusy(true);
    setError("");
    try {
      onCreated(await create({ name, mode }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Create API key" onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-5">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Name" hint="So you can tell keys apart, for example “Backend” or “Staging”.">
          {(id) => <Input id={id} name="name" placeholder="Backend" maxLength={60} />}
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-800">Mode</legend>
          {(
            [
              ["test", "Test", "Sandbox only. No real money moves."],
              ["live", "Live", verified ? "Real payments from real customers." : "Available after verification."],
            ] as const
          ).map(([value, label, hint]) => {
            const disabled = value === "live" && !verified;
            return (
              <label
                key={value}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
                  mode === value ? "border-brand-600 bg-brand-50/50" : "border-ink-200"
                } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
              >
                <input type="radio" name="mode" value={value} checked={mode === value} disabled={disabled} onChange={() => setMode(value)} className="mt-0.5 accent-brand-600" />
                <span>
                  <span className="block text-sm font-medium text-ink-900">{label}</span>
                  <span className="block text-sm text-ink-500">{hint}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create key
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Shows a new key's secret once, with a copy button. */
export function SecretReveal({ apiKey, onDone }: { apiKey: ApiKey; onDone: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(apiKey.secret ?? "");
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Alert tone="amber">This is the only time you&apos;ll see this key. Store it in your server&apos;s secrets manager now.</Alert>
      <div className="flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-[13px] break-all text-ink-900 select-all">{apiKey.secret}</code>
        <Button variant="secondary" size="sm" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <div className="flex justify-end">
        <Button onClick={onDone}>I&apos;ve saved it</Button>
      </div>
    </div>
  );
}
