"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { BUSINESS_TYPES, COUNTRIES, OWNER_ID_TYPES } from "@/lib/format";
import { AuthFrame } from "@/components/auth-frame";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}

/** Fields can be pre-filled from the website: /register?email=…&business=…&country=SO */
function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const prefill = {
    email: params.get("email") ?? "",
    business: params.get("business") ?? "",
    country: Object.keys(COUNTRIES).includes(params.get("country") ?? "") ? (params.get("country") as string) : "SO",
  };
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
        await api("/owner/id-image", { method: "POST", form: upload });
      }
      router.replace("/overview");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title="Create your business account"
      subtitle="Get test API keys in a minute. Verify your business to go live."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-navy-700 hover:text-navy-900">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Your full name">{(id) => <Input id={id} name="full_name" autoComplete="name" required minLength={2} />}</Field>
        <Field label="Work email">{(id) => <Input id={id} name="email" type="email" autoComplete="email" defaultValue={prefill.email} required />}</Field>
        <Field label="Phone" hint="Optional. The number ImaraPay can reach you on.">
          {(id) => <Input id={id} name="phone" type="tel" autoComplete="tel" placeholder="+252 61 234 5678" />}
        </Field>
        <Field label="ID type" hint="Optional. National ID or passport.">
          {(id) => (
            <Select id={id} name="id_type" defaultValue="">
              <option value="">Not provided</option>
              {Object.entries(OWNER_ID_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="ID number" hint="Optional. The number printed on the ID.">
          {(id) => <Input id={id} name="id_number" autoComplete="off" maxLength={40} />}
        </Field>
        <Field label="ID image" hint="Optional. A photo or scan of the ID. PDF, JPG or PNG, up to 10 MB.">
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
        <Field label="Password" hint="At least 10 characters.">
          {(id) => <Input id={id} name="password" type="password" autoComplete="new-password" required minLength={10} />}
        </Field>

        <div className="mt-2 border-t border-ink-100 pt-5">
          <p className="mb-4 text-xs font-semibold tracking-wider text-ink-500 uppercase">Your business</p>
          <div className="grid gap-4">
            <Field label="Legal business name" hint="As it appears on your registration documents.">
              {(id) => <Input id={id} name="legal_name" defaultValue={prefill.business} required minLength={2} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Country">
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
              <Field label="Business type">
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
          </div>
        </div>

        <Button type="submit" loading={busy} className="mt-2 w-full">
          Create account
        </Button>
      </form>
    </AuthFrame>
  );
}
