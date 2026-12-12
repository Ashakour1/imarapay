"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { BUSINESS_TYPES, COUNTRIES } from "@/lib/format";
import { merchantName, useMerchant } from "@/lib/merchant";
import { Alert, Field, Input, Select, Spinner } from "@/components/ui";
import { FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";

type Tier = { code: string; name: string; description: string | null; isActive: boolean; maxPerTransaction: number | null; maxMonthlyVolume: number | null };
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const usd = (cents: number | null) => (cents === null ? "no cap" : `$${(cents / 100).toLocaleString("en-US")}`);

/** Edit a business's details and plan. */
export default function EditMerchantPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error } = useMerchant(id);
  const [tiers, setTiers] = useState<Tier[]>([]);

  useEffect(() => {
    adminApi<{ data: Tier[] }>("/tiers")
      .then((r) => setTiers(r.data))
      .catch(() => {});
  }, []);

  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const m = data.merchant;
  const back = `/admin/merchants/${id}`;

  return (
    <FormPage
      back={{ href: back, label: merchantName(m) }}
      title="Edit merchant"
      description="Changes apply straight away and are recorded in the activity log."
      submitLabel="Save changes"
      onSubmit={async (f) => {
        await adminApi(`/merchants/${id}`, {
          method: "PATCH",
          body: {
            legalName: text(f, "legalName"),
            tradingName: text(f, "tradingName"),
            country: f.get("country"),
            businessType: f.get("businessType"),
            registrationNo: text(f, "registrationNo"),
            website: text(f, "website"),
            ...(f.get("tierCode") ? { tierCode: f.get("tierCode") } : {}),
          },
        });
        router.push(back);
      }}
    >
      <FormSection title="Business details" description="Keep these matching the registration documents.">
        <Field label="Legal business name">{(fid) => <Input id={fid} name="legalName" defaultValue={m.legalName} required minLength={2} />}</Field>
        <Field label="Trading name" hint="Optional. The name customers see.">
          {(fid) => <Input id={fid} name="tradingName" defaultValue={m.tradingName ?? ""} />}
        </Field>
        <FieldRow>
          <Field label="Country">
            {(fid) => (
              <Select id={fid} name="country" defaultValue={m.country}>
                {Object.entries(COUNTRIES).map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Business type">
            {(fid) => (
              <Select id={fid} name="businessType" defaultValue={m.businessType}>
                {Object.entries(BUSINESS_TYPES).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </FieldRow>
        <FieldRow>
          <Field label="Registration number">{(fid) => <Input id={fid} name="registrationNo" defaultValue={m.registrationNo ?? ""} />}</Field>
          <Field label="Website">{(fid) => <Input id={fid} name="website" type="url" placeholder="https://" defaultValue={m.website ?? ""} />}</Field>
        </FieldRow>
      </FormSection>

      <FormSection title="Plan" description="The plan sets this business's default limits. Its own limits, if any, take priority.">
        {tiers.length === 0 ? (
          <Spinner />
        ) : (
          <div className="grid gap-2">
            {tiers
              .filter((t) => t.isActive || t.code === m.tierCode)
              .map((t) => (
                <label key={t.code} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 px-4 py-3 has-[:checked]:border-navy-600 has-[:checked]:bg-navy-50/50 has-[:checked]:ring-1 has-[:checked]:ring-navy-600">
                  <input type="radio" name="tierCode" value={t.code} defaultChecked={t.code === m.tierCode} className="mt-0.5 accent-navy-700" />
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">{t.name}</span>
                    <span className="block text-sm text-ink-500">
                      {t.description} Up to {usd(t.maxPerTransaction)} per payment, {usd(t.maxMonthlyVolume)} a month.
                    </span>
                  </span>
                </label>
              ))}
          </div>
        )}
      </FormSection>
    </FormPage>
  );
}
