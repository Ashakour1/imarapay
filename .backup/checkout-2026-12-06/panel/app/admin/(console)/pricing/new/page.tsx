"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin, type AdminMerchantRow } from "@/lib/admin";
import type { GatewayRow } from "@/lib/gateways";
import { Alert, Field, Select, Spinner } from "@/components/ui";
import { ChoiceCards, FieldRow, FormPage, FormSection } from "@/components/admin/page-parts";
import { PriceFields, readPrice } from "@/components/admin/price-fields";

/** Add a price: a platform default for one currency, or a business's own price. */
export default function NewPricePage() {
  const router = useRouter();
  const { me } = useAdmin();
  const [gateways, setGateways] = useState<GatewayRow[] | null>(null);
  const [merchants, setMerchants] = useState<AdminMerchantRow[]>([]);
  const [who, setWho] = useState<"business" | "everyone">("business");
  const [method, setMethod] = useState("");
  const [currency, setCurrency] = useState("");

  useEffect(() => {
    adminApi<{ data: GatewayRow[] }>("/gateways").then((r) => {
      setGateways(r.data);
      setMethod(r.data[0]?.code ?? "");
    });
    adminApi<{ data: AdminMerchantRow[] }>("/merchants")
      .then((r) => setMerchants(r.data))
      .catch(() => {});
  }, []);

  if (!can(me.role, "finance")) return <Alert tone="blue">Only finance can change prices.</Alert>;
  if (!gateways) return <Spinner />;
  const gw = gateways.find((g) => g.code === method);
  const unit = currency || gw?.currencies[0] || "USD";

  return (
    <FormPage
      back={{ href: "/admin/pricing", label: "Pricing" }}
      title="Add a price"
      description="Payments already made keep the fee they were charged. New payments use the new price straight away."
      submitLabel="Add price"
      onSubmit={async (f) => {
        const merchantId = who === "business" ? String(f.get("merchantId") ?? "") : null;
        if (who === "business" && !merchantId) throw new Error("Choose the business");
        await adminApi("/pricing", { method: "POST", body: { merchantId, method, currency: currency || null, ...readPrice(f, unit) } });
        router.push("/admin/pricing");
      }}
    >
      <FormSection title="Who pays it">
        <ChoiceCards
          name="who"
          value={who}
          onChange={setWho}
          options={[
            { value: "business", label: "One business", hint: "A discount or custom deal." },
            { value: "everyone", label: "Every business", hint: "A platform price for one currency." },
          ]}
        />
        {who === "business" ? (
          <Field label="Business">
            {(id) => (
              <Select id={id} name="merchantId" defaultValue="" required>
                <option value="" disabled>
                  Choose a business…
                </option>
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.tradingName || m.legalName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
      </FormSection>

      <FormSection title="Gateway and currency">
        <FieldRow>
          <Field label="Gateway">
            {(id) => (
              <Select
                id={id}
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value);
                  setCurrency("");
                }}
              >
                {gateways.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Currency" hint={who === "everyone" ? "A platform price needs one currency; the default covers the rest." : undefined}>
            {(id) => (
              <Select id={id} value={currency} onChange={(e) => setCurrency(e.target.value)} required={who === "everyone"}>
                <option value="" disabled={who === "everyone"}>
                  {who === "everyone" ? "Choose…" : "All currencies"}
                </option>
                {(gw?.currencies ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </FieldRow>
      </FormSection>

      <PriceFields key={`${method}-${unit}`} unit={unit} commissionBps={gw?.commission?.percentBps ?? null} />
    </FormPage>
  );
}
