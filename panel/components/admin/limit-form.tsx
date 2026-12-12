"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { CURRENCIES } from "@/lib/format";
import { DECIMALS, toMinor } from "@/lib/money";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Input, Select, Spinner } from "@/components/ui";
import type { Limit, LimitsResponse } from "./limits-card";
import { FieldRow, FormPage, FormSection } from "./page-parts";

const major = (minor: number | null, c: string) => (minor === null ? "" : String(minor / 10 ** (DECIMALS[c] ?? 2)));

/** The page for adding (currency = undefined) or editing one currency's limit. */
export function LimitFormPage({ currency }: { currency?: string }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error } = useMerchant(id);
  const [limits, setLimits] = useState<LimitsResponse | null>(null);
  const [chosen, setChosen] = useState(currency ?? "");

  useEffect(() => {
    adminApi<LimitsResponse>(`/merchants/${id}/limits`).then((r) => {
      setLimits(r);
      if (!currency) setChosen(CURRENCIES.find((c) => !r.data.some((l) => l.currency === c)) ?? "USD");
    });
  }, [id, currency]);

  if (!data || !limits) return error ? <Alert>{error}</Alert> : <Spinner />;
  const existing: Limit | undefined = currency ? limits.data.find((l) => l.currency === currency) : undefined;
  if (currency && !existing) return <Alert>No {currency} limit for this merchant.</Alert>;
  const free = CURRENCIES.filter((c) => !limits.data.some((l) => l.currency === c));
  const back = `/admin/merchants/${id}?tab=limits`;
  const unit = chosen || "USD";

  return (
    <FormPage
      back={{ href: back, label: merchantName(data.merchant) }}
      title={existing ? `Edit ${currency} limit` : "Add a limit"}
      description="Payments past a limit are refused before they reach the operator. Leave a box empty for no limit."
      submitLabel={existing ? "Save limit" : "Add limit"}
      onSubmit={async (f) => {
        const money = (k: string) => {
          const raw = String(f.get(k) ?? "").trim();
          if (!raw) return null;
          const v = toMinor(raw, unit);
          if (v === null) throw new Error("Enter amounts like 500 or 1250.50");
          return v;
        };
        const count = String(f.get("maxDailyCount") ?? "").trim();
        const body = {
          currency: unit,
          maxPerTransaction: money("maxPerTransaction"),
          maxDailyVolume: money("maxDailyVolume"),
          maxDailyCount: count ? Number(count) : null,
          note: String(f.get("note") ?? "").trim() || null,
        };
        if (body.maxPerTransaction === null && body.maxDailyVolume === null && body.maxDailyCount === null) {
          throw new Error("Set at least one limit, or remove the limit instead.");
        }
        await adminApi(`/merchants/${id}/limits`, { method: "PUT", body });
        router.push(back);
      }}
    >
      <FormSection title="Currency" description="Each currency has its own limit.">
        {existing ? (
          <Field label="Currency">{(fid) => <Input id={fid} value={currency} disabled readOnly />}</Field>
        ) : free.length ? (
          <Field label="Currency">
            {(fid) => (
              <Select id={fid} value={chosen} onChange={(e) => setChosen(e.target.value)}>
                {free.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <Alert tone="blue">Every currency already has a limit. Edit one instead.</Alert>
        )}
      </FormSection>

      <FormSection title="Limits" description={`Amounts in ${unit}.`}>
        <FieldRow>
          <Field label="Largest single payment" hint="e.g. 500">
            {(fid) => <Input id={fid} name="maxPerTransaction" inputMode="decimal" defaultValue={major(existing?.maxPerTransaction ?? null, unit)} />}
          </Field>
          <Field label="Largest total per day" hint="e.g. 10000">
            {(fid) => <Input id={fid} name="maxDailyVolume" inputMode="decimal" defaultValue={major(existing?.maxDailyVolume ?? null, unit)} />}
          </Field>
        </FieldRow>
        <Field label="Most payments per day" hint="e.g. 300">
          {(fid) => <Input id={fid} name="maxDailyCount" type="number" min={1} step={1} defaultValue={existing?.maxDailyCount ?? ""} />}
        </Field>
      </FormSection>

      <FormSection title="Note" description="Optional. Why this limit, for the rest of the team.">
        <Field label="Note">{(fid) => <Input id={fid} name="note" maxLength={300} defaultValue={existing?.note ?? ""} placeholder="New business: low limits for the first month" />}</Field>
      </FormSection>
    </FormPage>
  );
}
