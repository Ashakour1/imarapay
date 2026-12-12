"use client";

import { useState } from "react";
import { DECIMALS, formatMoney, toMinor } from "@/lib/money";
import { pct } from "@/lib/gateways";
import { Field, Input } from "@/components/ui";
import { FieldRow, FormSection } from "./page-parts";

const major = (minor: number | null | undefined, c: string) => (minor == null || minor === 0 ? "" : String(minor / 10 ** (DECIMALS[c] ?? 2)));

/** Reads the price boxes from the form: percentage and amounts (in the currency's main unit). */
export function readPrice(f: FormData, unit: string) {
  const percent = Number(String(f.get("percent") ?? "").replace(",", "."));
  if (!(percent >= 0 && percent <= 100)) throw new Error("Enter a percentage between 0 and 100");
  const money = (k: string, empty: number | null) => {
    const raw = String(f.get(k) ?? "").trim();
    if (!raw) return empty;
    const v = toMinor(raw, unit);
    if (v === null) throw new Error("Enter amounts like 0.10 or 20");
    return v;
  };
  return {
    percentBps: Math.round(percent * 100),
    fixedAmount: money("fixed", 0),
    minFee: money("minFee", 0),
    maxFee: money("maxFee", null),
    note: String(f.get("note") ?? "").trim() || null,
  };
}

/** The price boxes, with a live example of what a $100 payment would cost. */
export function PriceFields({
  unit,
  commissionBps,
  initial,
}: {
  unit: string;
  commissionBps: number | null;
  initial?: { percentBps: number; fixedAmount: number; minFee: number; maxFee: number | null; note: string | null };
}) {
  const [percent, setPercent] = useState(initial ? String(initial.percentBps / 100) : "2.5");
  const [fixed, setFixed] = useState(major(initial?.fixedAmount, unit));
  const example = 10000; // 100.00
  const pctNum = Number(percent.replace(",", ".")) || 0;
  const fee = Math.round((example * pctNum) / 100) + (toMinor(fixed || "0", unit) ?? 0);
  const cost = commissionBps === null ? null : Math.round((example * commissionBps) / 10000);

  return (
    <>
      <FormSection title="Price" description="A percentage of each payment, plus an optional fixed amount.">
        <FieldRow>
          <Field label="Percentage" hint={commissionBps === null ? undefined : `The operator takes ${pct(commissionBps)}.`}>
            {(id) => <Input id={id} name="percent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} required />}
          </Field>
          <Field label={`Fixed fee (${unit})`} hint="Optional, e.g. 0.10">
            {(id) => <Input id={id} name="fixed" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} placeholder="0" />}
          </Field>
        </FieldRow>
        <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700">
          On a {formatMoney(example, unit)} payment the business pays <strong className="text-ink-900">{formatMoney(fee, unit)}</strong>
          {cost !== null ? (
            <>
              , the operator takes {formatMoney(cost, unit)}, and ImaraPay keeps{" "}
              <strong className={fee - cost < 0 ? "text-red-700" : "text-brand-700"}>{formatMoney(fee - cost, unit)}</strong>
            </>
          ) : null}
          .
        </div>
      </FormSection>
      <FormSection title="Minimum and maximum" description="Optional. Keeps the fee on very small or very large payments sensible.">
        <FieldRow>
          <Field label={`Minimum fee (${unit})`} hint="e.g. 0.05">
            {(id) => <Input id={id} name="minFee" inputMode="decimal" defaultValue={major(initial?.minFee, unit)} />}
          </Field>
          <Field label={`Maximum fee (${unit})`} hint="Empty = no cap">
            {(id) => <Input id={id} name="maxFee" inputMode="decimal" defaultValue={major(initial?.maxFee, unit)} />}
          </Field>
        </FieldRow>
      </FormSection>
      <FormSection title="Note" description="Optional. Why this price exists.">
        <Field label="Note">{(id) => <Input id={id} name="note" maxLength={300} defaultValue={initial?.note ?? ""} placeholder="Volume discount agreed 6 Nov 2026" />}</Field>
      </FormSection>
    </>
  );
}
