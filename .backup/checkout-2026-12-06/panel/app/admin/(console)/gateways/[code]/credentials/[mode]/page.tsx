"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { adminApi } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { useConnectors, useGateway } from "@/lib/gateways";
import { Alert, Field, Input, Spinner } from "@/components/ui";
import { ChoiceCards, FormPage, FormSection } from "@/components/admin/page-parts";

/** ImaraPay's merchant number and API secrets with the operator, for test or live. */
export default function CredentialsPage() {
  const { code, mode: rawMode } = useParams<{ code: string; mode: string }>();
  const mode = rawMode === "live" ? "live" : "test";
  const router = useRouter();
  const { me } = useAdmin();
  const { data, error } = useGateway(code);
  const [rows, setRows] = useState<{ k: string; v: string }[]>([{ k: "", v: "" }]);
  const [secrets, setSecrets] = useState<"keep" | "replace">("keep");
  const connectors = useConnectors();

  if (me.role !== "super_admin") return <Alert tone="blue">Only super admins can change credentials.</Alert>;
  if (!data) return error ? <Alert>{error}</Alert> : <Spinner />;
  const p = data.provider;
  const current = data.accounts.find((a) => a.mode === mode);
  const hasSaved = Boolean(current?.hasCredentials);
  const replacing = !hasSaved || secrets === "replace";
  const back = `/admin/gateways/${code}?tab=credentials`;
  const connector = connectors.find((c) => c.code === p.connector);
  const fields = connector && !connector.testOnly ? connector.credentialFields : null;

  return (
    <FormPage
      back={{ href: back, label: p.name }}
      title={`${mode === "live" ? "Live" : "Test"} credentials for ${p.name}`}
      description={`The merchant number and API secrets ${p.operator} gave ImaraPay. Secrets are encrypted when saved and are never shown again.`}
      submitLabel="Save credentials"
      onSubmit={async (f) => {
        const merchantCode = String(f.get("merchantCode") ?? "").trim() || null;
        let credentials: Record<string, string> | undefined;
        if (replacing && fields) {
          // The connector's own fields: required ones must be filled in.
          credentials = {};
          for (const fld of fields) {
            const v = String(f.get(`cred_${fld.key}`) ?? "").trim();
            if (!v && !fld.optional) throw new Error(`Enter the ${fld.label}`);
            if (v) credentials[fld.key] = v;
          }
        } else if (replacing) {
          const filled = rows.filter((r) => r.k.trim());
          if (filled.some((r) => !r.v)) throw new Error("Every secret needs a value");
          credentials = Object.fromEntries(filled.map((r) => [r.k.trim(), r.v]));
        }
        await adminApi(`/gateways/${code}/accounts/${mode}`, {
          method: "PUT",
          body: { merchantCode, ...(credentials ? { credentials } : {}) },
        });
        router.push(back);
      }}
    >
      <FormSection title="Merchant number" description="The paybill, short code or merchant ID for ImaraPay.">
        <Field label="Merchant number">{(id) => <Input id={id} name="merchantCode" defaultValue={current?.merchantCode ?? ""} className="font-mono" />}</Field>
      </FormSection>

      <FormSection
        title={fields ? `${connector!.name} credentials` : "API secrets"}
        description={fields ? `What ${connector!.name} gave ImaraPay for ${mode === "live" ? "production" : "its sandbox"}.` : "Each secret has a name (like api_key) and a value."}
      >
        {hasSaved ? (
          <ChoiceCards
            name="secrets"
            value={secrets}
            onChange={setSecrets}
            options={[
              { value: "keep", label: "Keep the saved secrets", hint: current!.credentialKeys.join(", ") },
              { value: "replace", label: "Replace them", hint: "Enter all secrets again." },
            ]}
          />
        ) : null}
        {replacing && fields ? (
          <div className="grid gap-4">
            {fields.map((fld) => (
              <Field key={fld.key} label={`${fld.label}${fld.optional ? " (optional)" : ""}`} hint={fld.hint}>
                {(id) => <Input id={id} name={`cred_${fld.key}`} type={fld.secret ? "password" : "text"} autoComplete="off" className="font-mono" />}
              </Field>
            ))}
          </div>
        ) : replacing ? (
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-2">
                <Input aria-label="Secret name" placeholder="api_key" value={r.k} className="font-mono" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, k: e.target.value } : x)))} />
                <Input aria-label="Secret value" type="password" autoComplete="off" placeholder="value" value={r.v} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, v: e.target.value } : x)))} />
              </div>
            ))}
            <button type="button" onClick={() => setRows([...rows, { k: "", v: "" }])} className="justify-self-start text-sm font-medium text-navy-700 hover:underline">
              + Add another secret
            </button>
          </div>
        ) : null}
        {mode === "test" ? <p className="text-xs text-ink-500">{fields ? `Optional. With them, test payments go to ${connector!.name}'s sandbox; without, to the built-in simulator.` : "Test mode uses the built-in simulator, so test credentials are optional."}</p> : null}
      </FormSection>
    </FormPage>
  );
}
