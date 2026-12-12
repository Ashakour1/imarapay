"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin, type FeeRule } from "@/lib/admin";
import { Alert, Spinner } from "@/components/ui";
import { DetailList, FormPage, FormSection } from "@/components/admin/page-parts";
import { PriceFields, readPrice } from "@/components/admin/price-fields";

/** Change a price's rate. Who pays it and which gateway stay the same. */
export default function EditPricePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useAdmin();
  const [rule, setRule] = useState<(FeeRule & { methodCurrencies: string[] }) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi<FeeRule & { methodCurrencies: string[] }>(`/pricing/${id}`)
      .then(setRule)
      .catch((e) => setError(e.message));
  }, [id]);

  if (!can(me.role, "finance")) return <Alert tone="blue">Only finance can change prices.</Alert>;
  if (!rule) return error ? <Alert>{error}</Alert> : <Spinner />;
  const unit = rule.currency ?? rule.methodCurrencies[0] ?? "USD";
  const isDefault = !rule.merchantId && !rule.currency;

  return (
    <FormPage
      back={{ href: "/admin/pricing", label: "Pricing" }}
      title="Edit price"
      description="New payments use the new price straight away. Payments already made keep the fee they were charged."
      submitLabel="Save price"
      onSubmit={async (f) => {
        await adminApi(`/pricing/${id}`, { method: "PATCH", body: readPrice(f, unit) });
        router.push("/admin/pricing");
      }}
    >
      <FormSection title="This price" description={isDefault ? "The platform default for this gateway: it can be changed but not deleted." : undefined}>
        <div className="rounded-xl border border-ink-100">
          <DetailList
            rows={[
              ["Who pays it", rule.merchantName ?? "Every business"],
              ["Gateway", rule.methodName ?? rule.method],
              ["Currency", rule.currency ?? "All currencies"],
            ]}
          />
        </div>
      </FormSection>
      <PriceFields unit={unit} commissionBps={rule.commissionBps} initial={rule} />
    </FormPage>
  );
}
