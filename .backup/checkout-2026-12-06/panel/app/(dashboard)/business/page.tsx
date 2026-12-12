"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { BUSINESS_TYPES, COUNTRIES, canManage } from "@/lib/format";
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader, Select } from "@/components/ui";

export default function BusinessPage() {
  const { me, refresh } = useSession();
  const m = me.merchant;
  const editable = canManage(me.user.role) && m.kybStatus !== "submitted";
  const [status, setStatus] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const orNull = (v: string) => (v.trim() ? v.trim() : null);
    setBusy(true);
    setStatus(null);
    try {
      await api("/merchant", {
        method: "PATCH",
        body: {
          legalName: f.legalName,
          tradingName: orNull(f.tradingName),
          businessType: f.businessType,
          registrationNo: orNull(f.registrationNo),
          website: orNull(f.website),
        },
      });
      await refresh();
      setStatus({ tone: "green", text: "Business details saved." });
    } catch (err) {
      setStatus({ tone: "red", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Business" description="These details appear on receipts and are checked during verification." />

      <Card>
        <CardHeader title="Business details" />
        <form onSubmit={onSubmit} className="grid gap-5 px-5 py-6 sm:px-6">
          {!canManage(me.user.role) ? <Alert tone="blue">Only the owner or an admin can change business details.</Alert> : null}
          {m.kybStatus === "submitted" ? <Alert tone="blue">Details are locked while your documents are in review.</Alert> : null}
          {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Legal business name">
              {(id) => <Input id={id} name="legalName" defaultValue={m.legalName} required minLength={2} disabled={!editable} />}
            </Field>
            <Field label="Trading name" hint="The name customers see, if different.">
              {(id) => <Input id={id} name="tradingName" defaultValue={m.tradingName ?? ""} disabled={!editable} />}
            </Field>
            <Field label="Business type">
              {(id) => (
                <Select id={id} name="businessType" defaultValue={m.businessType} disabled={!editable}>
                  {Object.entries(BUSINESS_TYPES).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Country" hint="Contact support to change your country.">
              {(id) => <Input id={id} value={COUNTRIES[m.country] ?? m.country} disabled readOnly />}
            </Field>
            <Field label="Registration number" hint="Leave empty if you're a sole trader without one.">
              {(id) => <Input id={id} name="registrationNo" defaultValue={m.registrationNo ?? ""} disabled={!editable} />}
            </Field>
            <Field label="Website or app link">
              {(id) => <Input id={id} name="website" type="url" placeholder="https://" defaultValue={m.website ?? ""} disabled={!editable} />}
            </Field>
          </div>

          {editable ? (
            <div className="flex justify-end border-t border-ink-100 pt-5">
              <Button type="submit" loading={busy}>
                Save changes
              </Button>
            </div>
          ) : null}
        </form>
      </Card>
    </>
  );
}
