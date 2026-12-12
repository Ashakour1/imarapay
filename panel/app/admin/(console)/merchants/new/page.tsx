"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { adminApi, ApiError } from "@/lib/api";
import { useAdmin } from "@/lib/admin";
import { BUSINESS_TYPES, COUNTRIES, CURRENCIES, DOC_TYPES, OWNER_ID_TYPES, ROLES, WALLETS } from "@/lib/format";
import { toMinor } from "@/lib/money";
import type { BusinessType, DocType } from "@/lib/types";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { BackLink, FieldRow } from "@/components/admin/page-parts";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const requiredFor = (type: BusinessType): DocType[] =>
  type === "sole_trader" ? ["director_id", "proof_of_address"] : ["registration_cert", "director_id", "proof_of_address"];

const docFields = (type: BusinessType): DocType[] => [...requiredFor(type), "tax_cert"];

const STEPS = [
  { title: "Business", description: "As it appears on the business's registration documents." },
  { title: "Owner", description: "The person responsible for the business. This is stored separately from the people who sign in." },
  { title: "Users", description: "Optional. Add one more person who can sign in. The owner already gets an account." },
  { title: "Documents", description: "Optional. PDF, JPG or PNG, up to 10 MB each. The owner can still replace these before review." },
  { title: "Payout", description: "Optional. Where this business gets paid. Finance can verify it afterwards." },
  { title: "Limits", description: "Optional. Payments past a limit are refused. Leave a box empty for no limit." },
] as const;

const USER_ROLES = ["admin", "developer", "viewer"] as const;

/** The field and message when an optional step was started but not finished. null means the step can be skipped. */
function stepError(index: number, f: FormData): [string, string] | null {
  if (index === 2) {
    const name = text(f, "userName");
    const email = text(f, "userEmail");
    const password = text(f, "userPassword");
    if (!name && !email && !password) return null;
    if (name.length < 2) return ["userName", "Enter the user's full name."];
    if (!email.includes("@")) return ["userEmail", "Enter the user's email."];
    if (password && password.length < 10) return ["userPassword", "A temporary password needs at least 10 characters."];
  }
  if (index === 4) {
    const number = text(f, "payoutAccountNumber");
    const name = text(f, "payoutAccountName");
    if (!number && !name && !text(f, "payoutBankName")) return null;
    if (name.length < 2) return ["payoutAccountName", "Enter the name on the payout account."];
    if (number.replace(/[\s-]/g, "").length < 4) return ["payoutAccountNumber", "Enter the account or wallet number."];
    if (String(f.get("payoutType") ?? "bank") === "bank" && text(f, "payoutBankName").length < 2) return ["payoutBankName", "Enter the bank's name."];
  }
  if (index === 5) {
    const currency = String(f.get("limitCurrency") || "USD");
    const badAmount = ["limitPerTransaction", "limitDailyVolume"].find((key) => text(f, key) && toMinor(text(f, key), currency) === null);
    if (badAmount) return [badAmount, "Enter an amount like 500 or 1250.50."];
    const count = text(f, "limitDailyCount");
    if (count && !/^[1-9]\d*$/.test(count)) return ["limitDailyCount", "Enter the number of payments as a whole number."];
  }
  return null;
}

const fieldsIn = (panel: HTMLElement) =>
  [...panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")];

/** The first step with an invalid field, or -1. Hidden steps are checked too, without showing them. */
function invalidStep(form: HTMLFormElement): number {
  const panels = [...form.querySelectorAll<HTMLElement>("[data-step]")];
  const wasHidden = panels.map((panel) => panel.hidden);
  for (const panel of panels) panel.hidden = false;
  let bad = -1;
  for (let i = 0; i < panels.length; i++) {
    if (fieldsIn(panels[i]).some((field) => !field.checkValidity())) {
      bad = i;
      break;
    }
  }
  panels.forEach((panel, i) => {
    panel.hidden = wasHidden[i];
  });
  return bad;
}

/** Staff add a business and its owner, one step at a time. */
export default function NewMerchantPage() {
  const router = useRouter();
  const { refreshStats } = useAdmin();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [businessType, setBusinessType] = useState<BusinessType>("company");
  const [payoutType, setPayoutType] = useState<"bank" | "mobile_wallet">("bank");
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const documents = docFields(businessType);
  const required = requiredFor(businessType);
  const last = STEPS.length - 1;

  function showStep(next: number) {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Opens the step that holds these fields and shows each message under its field. False if none of them is on the form. */
  function flag(wrong: Record<string, string>) {
    const first = [...(formRef.current?.elements ?? [])].find((field) => (field as HTMLInputElement).name in wrong) as HTMLInputElement | undefined;
    const panel = first?.closest<HTMLElement>("[data-step]");
    if (!first || !panel) return false;
    setError("");
    setProblems(wrong);
    setStep(Number(panel.dataset.step));
    requestAnimationFrame(() => {
      first.scrollIntoView({ block: "center", behavior: "smooth" });
      first.focus({ preventScroll: true });
    });
    return true;
  }

  function goNext() {
    const panel = formRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    const field = panel ? fieldsIn(panel).find((item) => !item.checkValidity()) : undefined;
    if (field) {
      field.reportValidity();
      return;
    }
    const wrong = formRef.current ? stepError(step, new FormData(formRef.current)) : null;
    if (wrong) {
      flag({ [wrong[0]]: wrong[1] });
      return;
    }
    showStep(step + 1);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const filled = new FormData(form);
    const optional = [2, 4, 5].map((index) => stepError(index, filled)).find(Boolean);
    if (optional) {
      flag({ [optional[0]]: optional[1] });
      return;
    }
    const bad = invalidStep(form);
    if (bad >= 0) {
      showStep(bad);
      requestAnimationFrame(() => {
        const panel = form.querySelector<HTMLElement>(`[data-step="${bad}"]`);
        if (panel) fieldsIn(panel).find((item) => !item.checkValidity())?.reportValidity();
      });
      return;
    }

    setBusy(true);
    setError("");
    try {
      const f = new FormData(form);
      const chosen = f.get("businessType");
      const type = chosen === "sole_trader" || chosen === "ngo" || chosen === "company" ? chosen : businessType;
      const r = await adminApi<{ id: string }>("/merchants", {
        method: "POST",
        body: {
          legalName: text(f, "legalName"),
          tradingName: text(f, "tradingName"),
          country: f.get("country"),
          businessType: type,
          registrationNo: text(f, "registrationNo"),
          ownerName: text(f, "ownerName"),
          ownerEmail: text(f, "ownerEmail"),
          ownerPhone: text(f, "ownerPhone"),
          ownerIdType: f.get("ownerIdType") || undefined,
          ownerIdNumber: text(f, "ownerIdNumber"),
        },
      });

      const failed: string[] = [];
      for (const docType of docFields(type)) {
        const file = f.get(`doc_${docType}`);
        if (!(file instanceof File) || file.size === 0) continue;
        const upload = new FormData();
        upload.set("type", docType);
        upload.set("file", file);
        try {
          await adminApi(`/merchants/${r.id}/documents`, { method: "POST", form: upload });
        } catch (err) {
          failed.push(`${DOC_TYPES[docType].label}: ${(err as Error).message}`);
        }
      }

      const idImage = f.get("ownerIdImage");
      if (idImage instanceof File && idImage.size > 0) {
        const upload = new FormData();
        upload.set("file", idImage);
        try {
          await adminApi(`/merchants/${r.id}/owner/id-image`, { method: "POST", form: upload });
        } catch (err) {
          failed.push(`ID image: ${(err as Error).message}`);
        }
      }

      if (text(f, "userName") || text(f, "userEmail")) {
        try {
          await adminApi(`/merchants/${r.id}/users`, {
            method: "POST",
            body: { fullName: text(f, "userName"), email: text(f, "userEmail"), role: f.get("userRole") || "developer", temporaryPassword: text(f, "userPassword") },
          });
        } catch (err) {
          failed.push(`User: ${(err as Error).message}`);
        }
      }

      if (text(f, "payoutAccountNumber")) {
        const accountType = String(f.get("payoutType") ?? "bank");
        try {
          await adminApi(`/merchants/${r.id}/payout-accounts`, {
            method: "POST",
            body: {
              type: accountType,
              currency: f.get("payoutCurrency") || "USD",
              accountName: text(f, "payoutAccountName"),
              accountNumber: text(f, "payoutAccountNumber"),
              bankName: accountType === "bank" ? text(f, "payoutBankName") : undefined,
              walletProvider: accountType === "mobile_wallet" ? f.get("payoutWallet") : undefined,
              isDefault: true,
            },
          });
        } catch (err) {
          failed.push(`Payout account: ${(err as Error).message}`);
        }
      }

      const limitCurrency = String(f.get("limitCurrency") || "USD");
      const perPayment = text(f, "limitPerTransaction") ? toMinor(text(f, "limitPerTransaction"), limitCurrency) : null;
      const perDay = text(f, "limitDailyVolume") ? toMinor(text(f, "limitDailyVolume"), limitCurrency) : null;
      const perDayCount = text(f, "limitDailyCount");
      if (perPayment !== null || perDay !== null || perDayCount) {
        try {
          await adminApi(`/merchants/${r.id}/limits`, {
            method: "PUT",
            body: {
              currency: limitCurrency,
              maxPerTransaction: perPayment,
              maxDailyVolume: perDay,
              maxDailyCount: perDayCount ? Number(perDayCount) : null,
              note: null,
            },
          });
        } catch (err) {
          failed.push(`Limit: ${(err as Error).message}`);
        }
      }

      await refreshStats();
      if (failed.length) sessionStorage.setItem(`merchant-doc-error:${r.id}`, failed.join(" "));
      router.push(failed.length ? `/admin/merchants/${r.id}?tab=verification` : `/admin/merchants/${r.id}`);
    } catch (err) {
      // Field names on this form match the API's, so a problem goes back to its step and shows under its field.
      const message = (err as Error).message;
      const wrong = Object.fromEntries(Object.entries(err instanceof ApiError ? err.fields : {}).map(([key, messages]) => [key, messages[0]]));
      if (/already has an account/i.test(message)) wrong.ownerEmail = message;
      if (!flag(wrong)) {
        setError(message);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      setBusy(false);
    }
  }

  return (
    <div className="w-full">
      <BackLink href="/admin/merchants">All merchants</BackLink>
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Add a merchant</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-500">
          Create a business account on someone&apos;s behalf. The owner gets an email to set their password.
        </p>
      </header>

      <ol className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((item, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={item.title}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => done && showStep(i)}
                className="flex w-full flex-col items-center gap-1.5 text-center disabled:cursor-default"
                aria-current={current ? "step" : undefined}
              >
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${
                    current ? "bg-navy-800 text-white" : done ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-400"
                  }`}
                >
                  {done ? (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12.5 9.5 17 19 7" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className={`w-full truncate text-xs font-medium ${current || done ? "text-ink-900" : "text-ink-400"}`}>{item.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <form
        ref={formRef}
        onSubmit={submit}
        onInput={(e) => {
          const name = (e.target as HTMLInputElement).name;
          setProblems((all) => (name in all ? Object.fromEntries(Object.entries(all).filter(([key]) => key !== name)) : all));
        }}
        noValidate
        className="overflow-hidden rounded-2xl border border-ink-100 bg-white"
      >
        {error ? (
          <div className="border-b border-ink-100 px-5 py-4 sm:px-8">
            <Alert>{error}</Alert>
          </div>
        ) : null}

        <div className="px-5 py-6 sm:px-8">
          <h2 className="text-base font-semibold text-ink-900">{STEPS[step].title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-500">{STEPS[step].description}</p>

          <div data-step={0} hidden={step !== 0} className="mt-5 grid gap-4">
            <FieldRow>
              <Field error={problems.legalName} label="Legal business name">{(id) => <Input id={id} name="legalName" aria-invalid={!!problems.legalName} required minLength={2} placeholder="Hodan Electronics Ltd" />}</Field>
              <Field error={problems.tradingName} label="Trading name" hint="Optional. The name customers see, if different.">
                {(id) => <Input id={id} name="tradingName" aria-invalid={!!problems.tradingName} placeholder="Hodan Electronics" />}
              </Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.country} label="Country">
                {(id) => (
                  <Select id={id} name="country" aria-invalid={!!problems.country} defaultValue="SO">
                    {Object.entries(COUNTRIES).map(([c, n]) => (
                      <option key={c} value={c}>
                        {n}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field error={problems.businessType} label="Business type">
                {(id) => (
                  <Select id={id} name="businessType" aria-invalid={!!problems.businessType} value={businessType} onChange={(e) => setBusinessType(e.target.value as BusinessType)}>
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
              <Field error={problems.registrationNo} label="Registration number" hint="Optional. Leave empty for a sole trader without one.">
                {(id) => <Input id={id} name="registrationNo" aria-invalid={!!problems.registrationNo} />}
              </Field>
            </FieldRow>
          </div>

          <div data-step={1} hidden={step !== 1} className="mt-5 grid gap-4">
            <FieldRow>
              <Field error={problems.ownerName} label="Full name">{(id) => <Input id={id} name="ownerName" aria-invalid={!!problems.ownerName} required minLength={2} autoComplete="off" />}</Field>
              <Field error={problems.ownerEmail} label="Email">{(id) => <Input id={id} name="ownerEmail" aria-invalid={!!problems.ownerEmail} type="email" required autoComplete="off" />}</Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.ownerPhone} label="Phone" hint="Optional. The number ImaraPay can reach this owner on.">
                {(id) => <Input id={id} name="ownerPhone" aria-invalid={!!problems.ownerPhone} type="tel" autoComplete="off" placeholder="+252 61 234 5678" />}
              </Field>
              <Field error={problems.ownerIdType} label="ID type" hint="Optional. National ID or passport.">
              {(id) => (
                <Select id={id} name="ownerIdType" aria-invalid={!!problems.ownerIdType} defaultValue="">
                  <option value="">Not provided</option>
                  {Object.entries(OWNER_ID_TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
              </Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.ownerIdNumber} label="ID number" hint="Optional. The number printed on the ID.">
                {(id) => <Input id={id} name="ownerIdNumber" aria-invalid={!!problems.ownerIdNumber} autoComplete="off" maxLength={40} />}
              </Field>
              <Field label="ID image" hint="Optional. A photo or scan of the ID. PDF, JPG or PNG, up to 10 MB.">
              {(id) => (
                <input
                  id={id}
                  name="ownerIdImage"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                  className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink-800 hover:file:bg-ink-200"
                />
              )}
              </Field>
            </FieldRow>
          </div>

          <div data-step={2} hidden={step !== 2} className="mt-5 grid gap-4">
            <FieldRow>
              <Field error={problems.userName} label="Full name" hint="Leave this step empty to skip it.">
                {(id) => <Input id={id} name="userName" aria-invalid={!!problems.userName} autoComplete="off" />}
              </Field>
              <Field error={problems.userEmail} label="Email">{(id) => <Input id={id} name="userEmail" aria-invalid={!!problems.userEmail} type="email" autoComplete="off" />}</Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.userRole} label="Role">
              {(id) => (
                <Select id={id} name="userRole" aria-invalid={!!problems.userRole} defaultValue="developer">
                  {USER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLES[role].label}
                    </option>
                  ))}
                </Select>
              )}
              </Field>
              <Field error={problems.userPassword} label="Temporary password" hint="Optional. Leave empty to email them an invite.">
                {(id) => <Input id={id} name="userPassword" aria-invalid={!!problems.userPassword} minLength={10} autoComplete="new-password" />}
              </Field>
            </FieldRow>
          </div>

          <div data-step={3} hidden={step !== 3} className="mt-5">
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-100">
              {documents.map((docType) => (
                <li key={docType} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-900">
                      {DOC_TYPES[docType].label}
                      {required.includes(docType) ? null : <span className="ml-2 font-normal text-ink-400">Optional</span>}
                    </p>
                    <p className="text-sm text-ink-500">{DOC_TYPES[docType].hint}</p>
                  </div>
                  <input
                    name={`doc_${docType}`}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                    aria-label={DOC_TYPES[docType].label}
                    className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink-800 hover:file:bg-ink-200"
                  />
                </li>
              ))}
            </ul>
          </div>

          <div data-step={4} hidden={step !== 4} className="mt-5 grid gap-4">
            <FieldRow>
              <Field error={problems.payoutType} label="Account type">
                {(id) => (
                  <Select id={id} name="payoutType" aria-invalid={!!problems.payoutType} value={payoutType} onChange={(e) => setPayoutType(e.target.value as "bank" | "mobile_wallet")}>
                    <option value="bank">Bank account</option>
                    <option value="mobile_wallet">Mobile wallet</option>
                  </Select>
                )}
              </Field>
              <Field error={problems.payoutCurrency} label="Currency">
                {(id) => (
                  <Select id={id} name="payoutCurrency" aria-invalid={!!problems.payoutCurrency} defaultValue="USD">
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.payoutAccountName} label="Name on the account">{(id) => <Input id={id} name="payoutAccountName" aria-invalid={!!problems.payoutAccountName} autoComplete="off" />}</Field>
              <Field error={problems.payoutAccountNumber} label={payoutType === "bank" ? "Account number" : "Wallet number"}>
                {(id) => <Input id={id} name="payoutAccountNumber" aria-invalid={!!problems.payoutAccountNumber} autoComplete="off" />}
              </Field>
            </FieldRow>
            {payoutType === "bank" ? (
              <Field error={problems.payoutBankName} label="Bank name">{(id) => <Input id={id} name="payoutBankName" aria-invalid={!!problems.payoutBankName} autoComplete="off" />}</Field>
            ) : (
              <Field error={problems.payoutWallet} label="Wallet">
                {(id) => (
                  <Select id={id} name="payoutWallet" aria-invalid={!!problems.payoutWallet} defaultValue="evc_plus">
                    {Object.entries(WALLETS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </div>

          <div data-step={5} hidden={step !== 5} className="mt-5 grid gap-4">
            <FieldRow>
              <Field error={problems.limitCurrency} label="Currency">
                {(id) => (
                  <Select id={id} name="limitCurrency" aria-invalid={!!problems.limitCurrency} defaultValue="USD">
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field error={problems.limitDailyCount} label="Most payments per day">{(id) => <Input id={id} name="limitDailyCount" aria-invalid={!!problems.limitDailyCount} type="number" min={1} step={1} placeholder="300" />}</Field>
            </FieldRow>
            <FieldRow>
              <Field error={problems.limitPerTransaction} label="Largest single payment">{(id) => <Input id={id} name="limitPerTransaction" aria-invalid={!!problems.limitPerTransaction} inputMode="decimal" placeholder="500" />}</Field>
              <Field error={problems.limitDailyVolume} label="Largest total per day">{(id) => <Input id={id} name="limitDailyVolume" aria-invalid={!!problems.limitDailyVolume} inputMode="decimal" placeholder="10000" />}</Field>
            </FieldRow>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-ink-100 bg-ink-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Button type="button" variant="ghost" onClick={() => router.push("/admin/merchants")}>
            Cancel
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {step > 0 ? (
              <Button type="button" variant="secondary" onClick={() => showStep(step - 1)} disabled={busy}>
                Back
              </Button>
            ) : null}
            {step < last ? (
              <Button type="button" onClick={goNext}>
                Continue
              </Button>
            ) : (
              <Button type="submit" loading={busy}>
                Add merchant
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
