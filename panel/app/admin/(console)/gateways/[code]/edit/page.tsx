"use client";

import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { DECIMALS, toMinor } from "@/lib/money";
import { useGateway } from "@/lib/gateways";
import { Alert, Field, Input, Spinner } from "@/components/ui";
import { FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";
import { ConnectionFields, CurrencyPicker, GatewayIdentityFields } from "@/components/admin/gateway-fields";

/** Edit a gateway's name, currencies and payment size. */
export default function EditGatewayPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const { data, error } = useGateway(code);

  if (me.role !== "super_admin") return <Alert tone="blue">Only super admins can change gateways.</Alert>;
  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const p = data.provider;
  const unit = p.currencies[0];
  const show = (v: number | null) => (v === null ? "" : String(v / 10 ** (DECIMALS[unit] ?? 2)));
  const back = `/admin/gateways/${code}`;

  return (
    <FormPage
      back={{ href: back, label: p.name }}
      title={`Edit ${p.name}`}
      description="Changes apply to new payments straight away."
      submitLabel="Save changes"
      onSubmit={async (f) => {
        const currencies = f.getAll("currencies").map(String);
        if (!currencies.length) throw new Error("Pick at least one currency");
        const min = toMinor(String(f.get("min") ?? ""), unit);
        const maxRaw = String(f.get("max") ?? "").trim();
        const max = maxRaw ? toMinor(maxRaw, unit) : null;
        if (!min || (maxRaw && !max)) throw new Error("Enter valid amounts, like 0.10 or 5000");

        await adminApi(`/gateways/${code}/details`, {
          method: "PATCH",
          body: { name: f.get("name"), operator: f.get("operator"), country: f.get("country"), type: f.get("type"), logo: String(f.get("logo") ?? "").trim(), connector: String(f.get("connector") ?? p.connector) },
        });
        await adminApi(`/gateways/${code}`, { method: "PATCH", body: { currencies, minAmount: min, maxAmount: max } });
        router.push(back);
      }}
    >
      <GatewayIdentityFields gateway={p} />
      <ConnectionFields gateway={p} />
      <FormSection title="Currencies" description="Which currencies customers can pay in.">
        <CurrencyPicker initial={p.currencies} />
      </FormSection>
      <FormSection title="Payment size" description={`Smallest and largest single payment, in ${unit}. Businesses' own limits can be lower.`}>
        <FieldRow>
          <Field label="Smallest payment" hint="e.g. 0.10">
            {(id) => <Input id={id} name="min" inputMode="decimal" defaultValue={show(p.minAmount)} required />}
          </Field>
          <Field label="Largest payment" hint="Empty = no limit">
            {(id) => <Input id={id} name="max" inputMode="decimal" defaultValue={show(p.maxAmount)} />}
          </Field>
        </FieldRow>
      </FormSection>
    </FormPage>
  );
}
