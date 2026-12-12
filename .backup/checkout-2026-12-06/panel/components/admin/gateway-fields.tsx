"use client";

import { useState } from "react";
import { COUNTRIES } from "@/lib/format";
import { GATEWAY_CURRENCIES, useConnectors, type Gateway } from "@/lib/gateways";
import { Field, Input, Select } from "@/components/ui";
import { FieldRow, FormSection } from "./page-parts";

/** The parts of the gateway form shared by "Add gateway" and "Edit gateway". */
export function GatewayIdentityFields({ gateway }: { gateway?: Gateway }) {
  return (
    <FormSection title="Gateway" description="How it appears to staff and to businesses.">
      <FieldRow>
        <Field label="Name">{(id) => <Input id={id} name="name" defaultValue={gateway?.name} placeholder="Sahal" required minLength={2} />}</Field>
        <Field label="Operator" hint="The company behind it.">
          {(id) => <Input id={id} name="operator" defaultValue={gateway?.operator} placeholder="Golis Telecom" required minLength={2} />}
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Country">
          {(id) => (
            <Select id={id} name="country" defaultValue={gateway?.country ?? "SO"}>
              {Object.entries(COUNTRIES).map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} name="type" defaultValue={gateway?.type ?? "mobile_money"}>
              <option value="mobile_money">Mobile money</option>
              <option value="bank">Bank</option>
              <option value="card">Card</option>
            </Select>
          )}
        </Field>
      </FieldRow>
      <Field label="Logo" hint="Optional. A file in the panel's public folder, like /logos/evcplus.webp">
        {(id) => <Input id={id} name="logo" defaultValue={gateway?.logo ?? ""} placeholder="/logos/…" />}
      </Field>
    </FormSection>
  );
}

/** Which connector ImaraPay uses to reach this gateway (server/gateways/). */
export function ConnectionFields({ gateway }: { gateway?: Gateway }) {
  const connectors = useConnectors();
  const [value, setValue] = useState(gateway?.connector ?? "sandbox");
  const current = connectors.find((c) => c.code === value);
  return (
    <FormSection title="Connection" description="Who ImaraPay calls to take these payments. Several gateways can share one connection, e.g. EVC Plus, ZAAD and SAHAL all through WaafiPay.">
      <Field label="Connects through" hint={current?.testOnly ? "Simulated payments only. Live mode needs a real connection." : current ? `Add ${current.name} credentials on the Credentials tab.` : undefined}>
        {(id) => (
          <Select id={id} name="connector" value={value} onChange={(e) => setValue(e.target.value)}>
            {(connectors.length ? connectors : [{ code: value, name: value }]).map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </FormSection>
  );
}

/** Currency chips; the chosen ones are sent as hidden "currencies" inputs. */
export function CurrencyPicker({ initial }: { initial: string[] }) {
  const [chosen, setChosen] = useState<string[]>(initial);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {GATEWAY_CURRENCIES.map((c) => {
          const on = chosen.includes(c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => setChosen(on ? chosen.filter((x) => x !== c) : [...chosen, c])}
              className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${on ? "border-navy-600 bg-navy-50 text-navy-900 ring-1 ring-navy-600" : "border-ink-200 text-ink-600 hover:border-ink-300"}`}
            >
              {c}
            </button>
          );
        })}
      </div>
      {chosen.map((c) => (
        <input key={c} type="hidden" name="currencies" value={c} />
      ))}
      <p className="text-xs text-ink-500">{chosen.length ? `Takes ${chosen.join(", ")}.` : "Pick at least one."}</p>
    </div>
  );
}
