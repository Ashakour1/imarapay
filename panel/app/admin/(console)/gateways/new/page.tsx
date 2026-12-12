"use client";

import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { Alert, Field, Input } from "@/components/ui";
import { FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";
import { ConnectionFields, CurrencyPicker, GatewayIdentityFields } from "@/components/admin/gateway-fields";

const percentToBps = (raw: FormDataEntryValue | null) => {
  const n = Number(String(raw ?? "0").replace(",", "."));
  if (!(n >= 0 && n <= 100)) throw new Error("Enter percentages between 0 and 100");
  return Math.round(n * 100);
};

export default function NewGatewayPage() {
  const router = useRouter();
  const { me } = useAdmin();
  if (me.role !== "super_admin") return <Alert tone="blue">Only super admins can add gateways.</Alert>;

  return (
    <FormPage
      back={{ href: "/admin/gateways", label: "Gateways" }}
      title="Add a gateway"
      description="A new way for customers to pay. It starts disabled, so nothing changes for businesses until you switch it on."
      submitLabel="Add gateway"
      onSubmit={async (f) => {
        const currencies = f.getAll("currencies").map(String);
        if (!currencies.length) throw new Error("Pick at least one currency");
        const r = await adminApi<{ code: string }>("/gateways", {
          method: "POST",
          body: {
            code: String(f.get("code") ?? "").trim(),
            name: f.get("name"),
            operator: f.get("operator"),
            country: f.get("country"),
            type: f.get("type"),
            logo: String(f.get("logo") ?? "").trim(),
            connector: String(f.get("connector") ?? "sandbox"),
            currencies,
            commissionBps: percentToBps(f.get("commission")),
            feeBps: percentToBps(f.get("fee")),
          },
        });
        router.push(`/admin/gateways/${r.code}`);
      }}
    >
      <FormSection title="Code" description="Businesses send this in the API as `method`. It can't be changed later.">
        <Field label="Code" hint="Lowercase letters, numbers and _, starting with a letter.">
          {(id) => <Input id={id} name="code" placeholder="golis_sahal" required pattern="[a-z][a-z0-9_]{1,30}" className="font-mono" />}
        </Field>
      </FormSection>
      <GatewayIdentityFields />
      <ConnectionFields />
      <FormSection title="Currencies" description="Which currencies customers can pay in.">
        <CurrencyPicker initial={["USD"]} />
      </FormSection>
      <FormSection title="Fees" description="The business pays both. Change them later: the gateway fee on the gateway page, the ImaraPay commission on Pricing.">
        <FieldRow>
          <Field label="Gateway fee %" hint="What the gateway charges. Passed on to the business.">
            {(id) => <Input id={id} name="commission" inputMode="decimal" defaultValue="1" />}
          </Field>
          <Field label="ImaraPay commission %" hint="What ImaraPay earns on top. Can be switched off later.">
            {(id) => <Input id={id} name="fee" inputMode="decimal" defaultValue="1.5" />}
          </Field>
        </FieldRow>
      </FormSection>
    </FormPage>
  );
}
