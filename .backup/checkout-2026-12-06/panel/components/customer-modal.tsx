"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Alert, Button, Field, Input, Modal } from "./ui";

export type Customer = {
  id: string;
  object: "customer";
  mode: "test" | "live";
  name: string | null;
  email: string | null;
  phone: string | null;
  metadata: Record<string, string>;
  created_at: string;
  stats?: { payments: number; total_paid: Record<string, number>; last_payment_at: string | null };
};

/** Add or edit a customer profile. The phone number is stored encrypted; only a masked version is shown again. */
export function CustomerModal({ mode, customer, onClose, onSaved }: { mode: "test" | "live"; customer?: Customer; onClose: () => void; onSaved: (c: Customer) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const val = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      let saved: Customer;
      if (customer) {
        const body: Record<string, unknown> = { name: val("name") || null, email: val("email") || null };
        if (val("phone")) body.phone = val("phone");
        saved = await api<Customer>(`/customers/${customer.id}`, { method: "PATCH", body });
      } else {
        saved = await api<Customer>(`/customers?mode=${mode}`, {
          method: "POST",
          body: { name: val("name") || undefined, email: val("email") || undefined, phone: val("phone") || undefined },
        });
      }
      onSaved(saved);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open title={customer ? "Edit customer" : `Add customer${mode === "test" ? " (test)" : ""}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Name">{(id) => <Input id={id} name="name" maxLength={120} defaultValue={customer?.name ?? ""} />}</Field>
        <Field label="Email" hint="Receipts are emailed here after each successful payment.">
          {(id) => <Input id={id} name="email" type="email" maxLength={200} defaultValue={customer?.email ?? ""} />}
        </Field>
        <Field label={customer ? "New phone number" : "Phone number"} hint={customer ? `Now ${customer.phone ?? "none"}. Leave empty to keep it.` : "With country code, e.g. +252 61 555 1234."}>
          {(id) => <Input id={id} name="phone" type="tel" placeholder="+252 61 555 1234" />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {customer ? "Save" : "Add customer"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
