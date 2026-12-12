"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { formatMoney, toMinor } from "@/lib/money";
import { currentRate, pct, useGateway } from "@/lib/gateways";
import { Alert, Field, Input, Select, Spinner } from "@/components/ui";
import { ChoiceCards, FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";

/** Add a new operator rate, starting now or on a later date. */
export default function NewRatePage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const { data, error } = useGateway(code);
  const [when, setWhen] = useState<"now" | "later">("now");

  if (!can(me.role, "finance")) return <Alert tone="blue">Only finance can change operator rates.</Alert>;
  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const p = data.provider;
  const unit = p.currencies[0];
  const current = currentRate(data);
  const back = `/admin/gateways/${code}?tab=rates`;

  return (
    <FormPage
      back={{ href: back, label: p.name }}
      title="Add a new operator rate"
      description={`What ${p.operator} charges ImaraPay per payment. ${current ? `Right now: ${pct(current.percentBps)}${current.fixedAmount ? ` + ${formatMoney(current.fixedAmount, unit)}` : ""}.` : ""} Payments already made keep the rate they were charged.`}
      submitLabel="Save rate"
      onSubmit={async (f) => {
        const percent = Number(String(f.get("percent") ?? "").replace(",", "."));
        if (!(percent >= 0 && percent <= 100)) throw new Error("Enter a percentage between 0 and 100");
        const fixedRaw = String(f.get("fixed") ?? "").trim();
        const fixed = fixedRaw ? toMinor(fixedRaw, unit) : 0;
        if (fixed === null) throw new Error("Enter the fixed fee like 0.10");
        const date = String(f.get("validFrom") ?? "");
        if (when === "later" && !date) throw new Error("Choose when the rate starts");

        await adminApi(`/gateways/${code}/commissions`, {
          method: "POST",
          body: {
            percentBps: Math.round(percent * 100),
            fixedAmount: fixed,
            currency: f.get("currency") || null,
            validFrom: when === "later" ? new Date(date).toISOString() : undefined,
            note: String(f.get("note") ?? "").trim(),
          },
        });
        router.push(back);
      }}
    >
      <FormSection title="Rate" description="A percentage of each payment, plus an optional fixed amount.">
        <FieldRow>
          <Field label="Percentage" hint="e.g. 1 for 1%">
            {(id) => <Input id={id} name="percent" inputMode="decimal" placeholder="1" required />}
          </Field>
          <Field label={`Fixed fee (${unit})`} hint="Optional, e.g. 0.05">
            {(id) => <Input id={id} name="fixed" inputMode="decimal" placeholder="0" />}
          </Field>
        </FieldRow>
        <Field label="Currency" hint="A rate for one currency beats the “all currencies” rate.">
          {(id) => (
            <Select id={id} name="currency" defaultValue="">
              <option value="">All currencies</option>
              {p.currencies.map((c) => (
                <option key={c} value={c}>
                  {c} only
                </option>
              ))}
            </Select>
          )}
        </Field>
      </FormSection>
      <FormSection title="Starts" description="Schedule it ahead when a new contract begins on a known date.">
        <ChoiceCards
          name="when"
          value={when}
          onChange={setWhen}
          options={[
            { value: "now", label: "Now", hint: "New payments use it straight away." },
            { value: "later", label: "On a date", hint: "Until then, the current rate stays." },
          ]}
        />
        {when === "later" ? <Field label="Start date and time">{(id) => <Input id={id} name="validFrom" type="datetime-local" required />}</Field> : null}
      </FormSection>
      <FormSection title="Note" description="Optional. Why the rate changed.">
        <Field label="Note">{(id) => <Input id={id} name="note" maxLength={300} placeholder="New contract signed 1 Dec 2026" />}</Field>
      </FormSection>
    </FormPage>
  );
}
