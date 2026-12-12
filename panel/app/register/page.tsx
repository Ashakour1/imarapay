"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { BUSINESS_TYPES, COUNTRIES, OWNER_ID_TYPES } from "@/lib/format";
import { AuthFrame } from "@/components/auth-frame";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

const STEPS = [
  { title: "You", heading: "About you", description: "You'll sign in with this email and password." },
  { title: "Business", heading: "Your business", description: "As it appears on your registration documents." },
  { title: "ID", heading: "Your ID", description: "Optional. Adding it now makes verification faster. You can skip this step." },
  { title: "Email", heading: "", description: "" },
] as const;

const NEXT = [
  { title: "Confirm your email", text: "Click the link we sent. It's needed before you submit your business." },
  { title: "Try it in test mode", text: "Your test API keys are ready. No real money moves." },
  { title: "Verify your business", text: "Add your documents. Our team reviews them." },
  { title: "Go live", text: "Once approved, switch to live keys and accept real payments." },
];

/** The server's name for each field, and the input it belongs to. */
const INPUTS: Record<string, string> = {
  "owner.fullName": "full_name",
  "owner.email": "email",
  "owner.phone": "phone",
  "owner.password": "password",
  legalName: "legal_name",
  country: "country",
  businessType: "business_type",
  "owner.idType": "id_type",
  "owner.idNumber": "id_number",
};

const stepOf = (field: Element) => Number(field.closest<HTMLElement>("[data-step]")?.dataset.step);

const check = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5 9.5 17 19 7" />
  </svg>
);

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}

/** Sign-up in short steps. Fields can be pre-filled from the website: /register?email=…&business=…&country=SO */
const RegisterForm = () => {
  const params = useSearchParams();
  const prefill = {
    email: params.get("email") ?? "",
    business: params.get("business") ?? "",
    country: Object.keys(COUNTRIES).includes(params.get("country") ?? "") ? (params.get("country") as string) : "SO",
  };
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const last = 2;

  const show = (next: number) => {
    setError("");
    setStep(next);
  };

  /** Checks the fields up to this step, and shows the first one that's wrong. */
  const valid = (upTo: number) => {
    const fields = [...(formRef.current?.querySelectorAll<HTMLInputElement>("[data-step] input, [data-step] select") ?? [])];
    const bad = fields.find((field) => stepOf(field) <= upTo && !field.checkValidity());
    if (!bad) return true;
    setStep(stepOf(bad));
    requestAnimationFrame(() => bad.reportValidity());
    return false;
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!valid(step)) return;
    if (step < last) return show(step + 1);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      await api("/auth/register", {
        method: "POST",
        body: {
          legalName: f.legal_name,
          country: f.country,
          businessType: f.business_type,
          owner: {
            fullName: f.full_name,
            email: f.email,
            phone: f.phone || undefined,
            idType: f.id_type || undefined,
            idNumber: f.id_number || undefined,
            password: f.password,
          },
        },
      });
      const image = f.id_image;
      if (image instanceof File && image.size > 0) {
        const upload = new FormData();
        upload.set("file", image);
        // The account exists by now, so a failed upload shouldn't stop sign-up. The ID can be added later.
        await api("/owner/id-image", { method: "POST", form: upload }).catch(() => {});
      }
      setEmail(String(f.email));
      setStep(3);
    } catch (err) {
      // Go back to the step with the problem and show it under the field.
      const message = (err as Error).message;
      const wrong: Record<string, string> = {};
      for (const [key, messages] of Object.entries(err instanceof ApiError ? err.fields : {})) {
        if (INPUTS[key] && messages[0]) wrong[INPUTS[key]] ??= messages[0];
      }
      if (/already has an account/i.test(message)) wrong.email = message;
      const first = [...(formRef.current?.elements ?? [])].find((field) => (field as HTMLInputElement).name in wrong) as HTMLInputElement | undefined;
      if (first) {
        setProblems(wrong);
        setStep(stepOf(first));
        requestAnimationFrame(() => first.focus());
      } else setError(message);
    } finally {
      setBusy(false);
    }
  };

  const done = step === 3;

  return (
    <AuthFrame
      title={done ? "Check your email" : "Create your business account"}
      subtitle={done ? "Your account is ready. One more thing before you can verify your business." : "Three short steps. Test API keys straight away."}
      footer={
        done ? null : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-navy-700 hover:text-navy-900">
              Sign in
            </Link>
          </>
        )
      }
    >
      <ol className="mb-6 grid grid-cols-4 gap-2">
        {STEPS.map((item, i) => {
          const past = i < step;
          const current = i === step;
          return (
            <li key={item.title}>
              <button
                type="button"
                disabled={!past || done}
                onClick={() => show(i)}
                aria-current={current ? "step" : undefined}
                className="flex w-full flex-col items-center gap-1.5 text-center disabled:cursor-default"
              >
                <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${current ? "bg-navy-800 text-white" : past ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-400"}`}>
                  {past ? check : i + 1}
                </span>
                <span className={`text-xs font-medium ${current || past ? "text-ink-900" : "text-ink-400"}`}>{item.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {done ? <Finished email={email} /> : null}

      <form
        ref={formRef}
        onSubmit={onSubmit}
        onInput={(e) => {
          const name = (e.target as HTMLInputElement).name;
          setProblems((all) => (name in all ? Object.fromEntries(Object.entries(all).filter(([key]) => key !== name)) : all));
        }}
        noValidate
        hidden={done}
        className="grid gap-4"
      >
        <div>
          <h2 className="text-base font-semibold text-ink-900">{STEPS[step].heading}</h2>
          <p className="mt-1 text-sm text-ink-500">{STEPS[step].description}</p>
        </div>
        {error ? <Alert>{error}</Alert> : null}

        <div data-step={0} hidden={step !== 0} className="grid gap-4">
          <Field label="Your full name" error={problems.full_name}>{(id) => <Input id={id} name="full_name" aria-invalid={!!problems.full_name} autoComplete="name" required minLength={2} />}</Field>
          <Field label="Work email" error={problems.email}>{(id) => <Input id={id} name="email" aria-invalid={!!problems.email} type="email" autoComplete="email" defaultValue={prefill.email} required />}</Field>
          <Field label="Phone" hint="Optional. The number ImaraPay can reach you on." error={problems.phone}>
            {(id) => <Input id={id} name="phone" aria-invalid={!!problems.phone} type="tel" autoComplete="tel" placeholder="+252 61 234 5678" />}
          </Field>
          <Field label="Password" hint="Your password needs at least 10 characters." error={problems.password}>
            {(id) => <Input id={id} name="password" aria-invalid={!!problems.password} type="password" autoComplete="new-password" required minLength={10} />}
          </Field>
        </div>

        <div data-step={1} hidden={step !== 1} className="grid gap-4">
          <Field label="Legal business name" error={problems.legal_name}>{(id) => <Input id={id} name="legal_name" aria-invalid={!!problems.legal_name} defaultValue={prefill.business} required minLength={2} />}</Field>
          <Field label="Country" error={problems.country}>
            {(id) => (
              <Select id={id} name="country" defaultValue={prefill.country} required>
                {Object.entries(COUNTRIES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Business type" error={problems.business_type}>
            {(id) => (
              <Select id={id} name="business_type" defaultValue="company" required>
                {Object.entries(BUSINESS_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div data-step={2} hidden={step !== 2} className="grid gap-4">
          <Field label="ID type" hint="National ID or passport." error={problems.id_type}>
            {(id) => (
              <Select id={id} name="id_type" defaultValue="">
                <option value="">Not now</option>
                {Object.entries(OWNER_ID_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="ID number" hint="The number printed on the ID." error={problems.id_number}>
            {(id) => <Input id={id} name="id_number" aria-invalid={!!problems.id_number} autoComplete="off" maxLength={40} />}
          </Field>
          <Field label="ID image" hint="A photo or scan. PDF, JPG or PNG, up to 10 MB.">
            {(id) => (
              <input
                id={id}
                name="id_image"
                type="file"
                accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink-800"
              />
            )}
          </Field>
        </div>

        <div className="mt-2 flex gap-2">
          {step > 0 ? (
            <Button type="button" variant="secondary" onClick={() => show(step - 1)} disabled={busy}>
              Back
            </Button>
          ) : null}
          <Button type="submit" loading={busy} className="flex-1">
            {step < last ? "Continue" : "Create account"}
          </Button>
        </div>
      </form>
    </AuthFrame>
  );
};

/** After sign-up: confirm the email, and what comes after that. */
const Finished = ({ email }: { email: string }) => {
  const [sent, setSent] = useState<"" | "sending" | "sent" | string>("");
  const resend = () => {
    setSent("sending");
    api("/profile/verify-email", { method: "POST", body: {} })
      .then(() => setSent("sent"))
      .catch((e) => setSent((e as Error).message));
  };

  return (
    <div className="grid gap-6">
      <div className="rounded-xl border border-navy-100 bg-navy-50 p-4 text-sm text-navy-900">
        We sent a link to <strong className="font-semibold break-words">{email}</strong>. Open it to confirm your email.
        <div className="mt-2">
          {sent === "sent" ? (
            <span className="font-semibold text-brand-700">New link sent.</span>
          ) : (
            <button onClick={resend} disabled={sent === "sending"} className="font-semibold text-navy-700 underline underline-offset-2 hover:text-navy-950 disabled:opacity-50">
              {sent === "sending" ? "Sending…" : "Didn't get it? Send it again"}
            </button>
          )}
          {sent && sent !== "sending" && sent !== "sent" ? <p className="mt-1 text-red-700">{sent}</p> : null}
        </div>
      </div>

      <div>
        <p className="mb-3 text-xs font-semibold tracking-wider text-ink-500 uppercase">What happens next</p>
        <ol className="grid gap-3">
          {NEXT.map((item, i) => (
            <li key={item.title} className="flex gap-3">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${i === 0 ? "bg-navy-800 text-white" : "bg-ink-100 text-ink-500"}`}>{i + 1}</span>
              <div>
                <p className="text-sm font-medium text-ink-900">{item.title}</p>
                <p className="text-sm text-ink-500">{item.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <Link href="/overview" className="inline-flex h-10 items-center justify-center rounded-lg bg-navy-800 px-4 text-sm font-medium text-white hover:bg-navy-900">
        Go to your dashboard
      </Link>
    </div>
  );
};
