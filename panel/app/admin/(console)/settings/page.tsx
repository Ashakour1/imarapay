"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { formatDate, timeAgo } from "@/lib/format";
import { INTEGRATIONS, formatMoney, toMinor } from "@/lib/money";
import { Alert, Button, Field, Input, PageHeader, Spinner } from "@/components/ui";
import { FieldRow, useTab } from "@/components/admin/page-parts";

type Saved = { updatedBy: string | null; updatedAt: string | null };
type Company = Saved & { platformName: string; legalName: string; supportEmail: string; supportPhone: string; website: string };
type EmailSettings = Saved & {
  mode: "log_only" | "smtp" | "env";
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordSet: boolean;
  envAvailable: boolean;
  fromName: string;
  fromAddress: string;
  replyTo: string;
};
type Payments = Saved & { checkoutHours: number; defaultIntegrations: string[]; approvalAbove: Record<string, number> };
type Notices = Saved & { announcement: string; tone: "info" | "warning"; maintenance: boolean; maintenanceMessage: string };
type Signups = Saved & { open: boolean };
type System = {
  environment: string;
  panelUrl: string;
  apiUrl: string | null;
  websiteUrl: string | null;
  database: string;
  encryption: "ok" | "missing";
  emailDelivery: "smtp" | "log_only";
  gateways: { active: number; live: number };
  node: string;
  startedAt: string;
};
type Settings = { company: Company; email: EmailSettings; payments: Payments; signups: Signups; notices: Notices; system: System };

const SECTIONS = [
  { key: "company", label: "Company", hint: "Name and support", icon: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10M8 7h3M8 11h3M8 15h3M2 21h20" },
  { key: "email", label: "Email", hint: "Mail server and sender", icon: "M3 6h18v12H3V6Zm0 0 9 7 9-7" },
  { key: "payments", label: "Payments", hint: "Checkout and new accounts", icon: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18M7 15h3" },
  { key: "signups", label: "Sign-ups", hint: "Who can create an account", icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm10-2v6M22 11h-6" },
  { key: "notices", label: "Notices", hint: "Announcements and maintenance", icon: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm13-3a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" },
  { key: "system", label: "System", hint: "Health and environment", icon: "M4 5h16v10H4zM8 19h8M12 15v4" },
] as const;
type Section = (typeof SECTIONS)[number]["key"];

const Icon = ({ d, className = "h-[18px] w-[18px]" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const SettingsPage = () => {
  const { me } = useAdmin();
  const [tab, setTab] = useTab(
    SECTIONS.map((s) => s.key),
    "company",
  );
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi<Settings>("/settings")
      .then(setSettings)
      .catch((e) => setError(e.message));
  }, []);

  if (!can(me.role, "staff")) return <Alert tone="blue">Only super admins can change system settings.</Alert>;

  // Saves one section and keeps the answer (the server returns the whole section).
  const save = async (section: Exclude<Section, "system">, body: object) => {
    const saved = await adminApi(`/settings/${section}`, { method: "PATCH", body });
    setSettings((s) => (s ? { ...s, [section]: saved } : s));
  };

  return (
    <>
      <PageHeader title="Settings" description="How ImaraPay runs for everyone: company details, email delivery, payments, sign-ups and notices. Every change is written to the audit log." />
      {error ? <Alert>{error}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:self-start">
          {SECTIONS.map((s) => {
            const active = tab === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setTab(s.key)}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "bg-white shadow-sm ring-1 ring-ink-100" : "hover:bg-white/70"}`}
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${active ? "bg-navy-800 text-white" : "bg-ink-100 text-ink-500"}`}>
                  <Icon d={s.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${active ? "text-ink-900" : "text-ink-700"}`}>{s.label}</span>
                  <span className="hidden truncate text-xs text-ink-500 lg:block">{s.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">
          {!settings ? (
            error ? null : <Spinner />
          ) : tab === "company" ? (
            <CompanyForm value={settings.company} onSave={(b) => save("company", b)} />
          ) : tab === "email" ? (
            <EmailForm value={settings.email} defaultTo={me.email} onSave={(b) => save("email", b)} />
          ) : tab === "payments" ? (
            <PaymentsForm value={settings.payments} onSave={(b) => save("payments", b)} />
          ) : tab === "signups" ? (
            <SignupsForm value={settings.signups} onSave={(b) => save("signups", b)} />
          ) : tab === "notices" ? (
            <NoticesForm value={settings.notices} onSave={(b) => save("notices", b)} />
          ) : (
            <SystemInfo system={settings.system} />
          )}
        </div>
      </div>
    </>
  );
};

export default SettingsPage;

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** One settings card: a title, the fields, and a Save bar with who changed it last. */
const SettingsCard = ({ title, description, saved, onSubmit, children }: { title: string; description: string; saved?: Saved; onSubmit?: (f: FormData) => Promise<void>; children: ReactNode }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!onSubmit) return;
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await onSubmit(new FormData(e.currentTarget));
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} onChange={() => setDone(false)} className="rounded-2xl border border-ink-100 bg-white">
      <div className="border-b border-ink-100 px-5 py-4 sm:px-6">
        <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
        <p className="mt-0.5 text-sm text-ink-500">{description}</p>
      </div>
      <div className="grid gap-5 px-5 py-5 sm:px-6">
        {error ? <Alert>{error}</Alert> : null}
        {children}
      </div>
      {onSubmit ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-ink-100 bg-ink-50/50 px-5 py-3 sm:px-6">
          <p className="text-xs text-ink-500">
            {done ? (
              <span className="font-medium text-brand-700">Saved.</span>
            ) : saved?.updatedAt ? (
              <span title={formatDate(saved.updatedAt, true)}>
                Last changed by {saved.updatedBy ?? "staff"}, {timeAgo(saved.updatedAt)}
              </span>
            ) : (
              "Using the default values."
            )}
          </p>
          <Button type="submit" loading={busy}>
            Save changes
          </Button>
        </div>
      ) : null}
    </form>
  );
};

const CompanyForm = ({ value, onSave }: { value: Company; onSave: (b: object) => Promise<void> }) => (
  <SettingsCard
    title="Company"
    description="Shown at the bottom of every email ImaraPay sends, and where users are told to ask for help."
    saved={value}
    onSubmit={(f) => onSave({ platformName: text(f, "platformName"), legalName: text(f, "legalName"), supportEmail: text(f, "supportEmail"), supportPhone: text(f, "supportPhone"), website: text(f, "website") })}
  >
    <FieldRow>
      <Field label="Platform name">{(id) => <Input id={id} name="platformName" defaultValue={value.platformName} required />}</Field>
      <Field label="Company legal name">{(id) => <Input id={id} name="legalName" defaultValue={value.legalName} required />}</Field>
    </FieldRow>
    <FieldRow>
      <Field label="Support email">{(id) => <Input id={id} name="supportEmail" type="email" defaultValue={value.supportEmail} required />}</Field>
      <Field label="Support phone" hint="Optional.">
        {(id) => <Input id={id} name="supportPhone" defaultValue={value.supportPhone} placeholder="+254 700 000 000" />}
      </Field>
    </FieldRow>
    <Field label="Website">{(id) => <Input id={id} name="website" type="url" defaultValue={value.website} required />}</Field>
  </SettingsCard>
);

const MODES = [
  { value: "log_only", label: "Save only", hint: "Emails aren't sent. Open them in Admin › Emails. For testing." },
  { value: "smtp", label: "Mail server (SMTP)", hint: "Send through your provider: Google Workspace, Zoho, Mailgun, SES…" },
  { value: "env", label: "Server .env", hint: "Send through SMTP_URL set on the server." },
] as const;

const EmailForm = ({ value, defaultTo, onSave }: { value: EmailSettings; defaultTo: string; onSave: (b: object) => Promise<void> }) => {
  const [mode, setMode] = useState(value.mode);
  const [to, setTo] = useState(defaultTo);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ status: string; error: string | null } | null>(null);
  const [testError, setTestError] = useState("");

  const sendTest = async () => {
    setTesting(true);
    setResult(null);
    setTestError("");
    try {
      setResult(await adminApi<{ status: string; error: string | null }>("/settings/email/test", { method: "POST", body: { to } }));
    } catch (err) {
      setTestError((err as Error).message);
    }
    setTesting(false);
  };

  return (
    <div className="grid gap-6">
      <SettingsCard
        title="Email delivery"
        description="Invitations, password resets and verification results go out this way."
        saved={value}
        onSubmit={(f) =>
          onSave({
            mode,
            ...(mode === "smtp"
              ? { host: text(f, "host"), port: Number(text(f, "port")), secure: f.get("secure") === "on", username: text(f, "username"), password: String(f.get("password") ?? "") }
              : {}),
            fromName: text(f, "fromName"),
            fromAddress: text(f, "fromAddress"),
            replyTo: text(f, "replyTo"),
          })
        }
      >
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="How emails are delivered">
          {MODES.filter((m) => m.value !== "env" || value.envAvailable || value.mode === "env").map((m) => (
            <label
              key={m.value}
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors ${mode === m.value ? "border-navy-700 bg-navy-50/40 ring-1 ring-navy-700" : "border-ink-200 hover:border-ink-300"}`}
            >
              <input type="radio" name="mode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className="sr-only" />
              <span className="text-sm font-semibold text-ink-900">{m.label}</span>
              <span className="text-xs leading-5 text-ink-500">{m.hint}</span>
            </label>
          ))}
        </div>

        {mode === "smtp" ? (
          <div className="grid gap-5 rounded-xl border border-ink-100 bg-ink-50/40 p-4 sm:p-5">
            <FieldRow>
              <Field label="Server address">{(id) => <Input id={id} name="host" defaultValue={value.host} placeholder="smtp.gmail.com" required />}</Field>
              <Field label="Port" hint="587 (STARTTLS) or 465 (TLS).">
                {(id) => <Input id={id} name="port" type="number" min={1} max={65535} defaultValue={value.port} required />}
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label="Username">{(id) => <Input id={id} name="username" defaultValue={value.username} autoComplete="off" />}</Field>
              <Field label="Password" hint={value.passwordSet ? "Saved and encrypted. Leave empty to keep it." : "Stored encrypted. Never shown again."}>
                {(id) => <Input id={id} name="password" type="password" autoComplete="new-password" placeholder={value.passwordSet ? "••••••••••" : ""} />}
              </Field>
            </FieldRow>
            <label className="flex items-center gap-2.5 text-sm text-ink-700">
              <input type="checkbox" name="secure" defaultChecked={value.secure} className="h-4 w-4 accent-navy-700" />
              Use TLS from the start (port 465)
            </label>
          </div>
        ) : null}

        <FieldRow>
          <Field label="Sender name">{(id) => <Input id={id} name="fromName" defaultValue={value.fromName} required />}</Field>
          <Field label="Sender address">{(id) => <Input id={id} name="fromAddress" type="email" defaultValue={value.fromAddress} required />}</Field>
        </FieldRow>
        <Field label="Reply-to address" hint="Optional. Where replies go, like your support inbox.">
          {(id) => <Input id={id} name="replyTo" type="email" defaultValue={value.replyTo} placeholder="support@getimarapay.com" />}
        </Field>
      </SettingsCard>

      <section className="rounded-2xl border border-ink-100 bg-white">
        <div className="border-b border-ink-100 px-5 py-4 sm:px-6">
          <h2 className="text-[15px] font-semibold text-ink-900">Send a test email</h2>
          <p className="mt-0.5 text-sm text-ink-500">Uses the saved settings. Save your changes first.</p>
        </div>
        <div className="grid gap-4 px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Send to">{(id) => <Input id={id} type="email" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
            </div>
            <Button type="button" variant="secondary" loading={testing} onClick={sendTest} disabled={!to}>
              Send test
            </Button>
          </div>
          {testError ? <Alert>{testError}</Alert> : null}
          {result ? (
            result.status === "sent" ? (
              <Alert tone="green">Sent to {to}. Check the inbox (and the spam folder).</Alert>
            ) : result.status === "logged" ? (
              <Alert tone="amber">Saved, not sent: delivery is set to &ldquo;Save only&rdquo;. Open it in Admin › Emails.</Alert>
            ) : (
              <Alert>
                <span className="font-medium">Couldn&apos;t send.</span> {result.error}
              </Alert>
            )
          ) : null}
        </div>
      </section>
    </div>
  );
};

const PaymentsForm = ({ value, onSave }: { value: Payments; onSave: (b: object) => Promise<void> }) => (
  <SettingsCard
    title="Payments"
    description="Rules for the whole platform."
    saved={value}
    onSubmit={(f) =>
      onSave({
        checkoutHours: Number(text(f, "checkoutHours")),
        defaultIntegrations: f.getAll("defaultIntegrations").map(String),
        approvalAbove: Object.fromEntries(APPROVAL_CURRENCIES.map((c) => [c, toMinor(text(f, `approve_${c}`) || "0", c) ?? 0])),
      })
    }
  >
    <Field label="Checkout pages stay open for" hint="Hours, from 1 to 168 (7 days). After that the page can't be paid.">
      {(id) => (
        <div className="flex max-w-56 items-center gap-2">
          <Input id={id} name="checkoutHours" type="number" min={1} max={168} defaultValue={value.checkoutHours} required />
          <span className="text-sm text-ink-500">hours</span>
        </div>
      )}
    </Field>
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-medium text-ink-800">Integration options for new businesses</legend>
      {Object.entries(INTEGRATIONS).map(([key, o]) => (
        <label key={key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 px-4 py-3 has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50/40">
          <input type="checkbox" name="defaultIntegrations" value={key} defaultChecked={value.defaultIntegrations.includes(key)} className="mt-0.5 h-4 w-4 accent-navy-700" />
          <span>
            <span className="block text-sm font-semibold text-ink-900">{o.label}</span>
            <span className="block text-sm text-ink-500">{o.body}</span>
          </span>
        </label>
      ))}
      <p className="text-xs text-ink-500">Existing businesses keep theirs. Change one business on its page in All merchants.</p>
    </fieldset>
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-medium text-ink-800">Second approval above</legend>
      <p className="text-sm text-ink-500">A staff refund or balance change bigger than this waits in Approvals until someone else approves it. 0 means every one needs a second approval.</p>
      <div className="flex flex-wrap gap-3">
        {APPROVAL_CURRENCIES.map((c) => (
          <label key={c} className="flex items-center gap-2">
            <Input name={`approve_${c}`} inputMode="decimal" defaultValue={value.approvalAbove?.[c] !== undefined ? formatMoney(value.approvalAbove[c], c).replace(/[^\d.]/g, "") : "0"} className="w-32" aria-label={`Limit in ${c}`} />
            <span className="text-sm font-medium text-ink-600">{c}</span>
          </label>
        ))}
      </div>
    </fieldset>
  </SettingsCard>
);

// The currencies ImaraPay takes payments in today.
const APPROVAL_CURRENCIES = ["USD", "KES"];

const NoticesForm = ({ value, onSave }: { value: Notices; onSave: (b: object) => Promise<void> }) => {
  const [maintenance, setMaintenance] = useState(value.maintenance);
  const [tone, setTone] = useState(value.tone);
  return (
    <SettingsCard
      title="Notices"
      description="Messages every business sees at the top of its dashboard."
      saved={value}
      onSubmit={(f) => onSave({ announcement: text(f, "announcement"), tone, maintenance, maintenanceMessage: text(f, "maintenanceMessage") })}
    >
      <Field label="Announcement" hint="Leave empty to hide it. For example: “M-Pesa payments are slow today. We're on it.”">
        {(id) => <Input id={id} name="announcement" defaultValue={value.announcement} maxLength={300} placeholder="Nothing shown" />}
      </Field>
      <div className="flex gap-2">
        {(["info", "warning"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTone(t)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ${tone === t ? (t === "info" ? "bg-navy-50 text-navy-900 ring-navy-300" : "bg-amber-50 text-amber-900 ring-amber-300") : "text-ink-600 ring-ink-200 hover:bg-ink-50"}`}>
            {t === "info" ? "Information (blue)" : "Warning (amber)"}
          </button>
        ))}
      </div>
      <label className="flex cursor-pointer items-start justify-between gap-6 rounded-xl border border-ink-200 p-4">
        <span>
          <span className="block text-sm font-semibold text-ink-900">Maintenance mode</span>
          <span className="mt-0.5 block text-sm text-ink-500">Business dashboards become read-only: people can look, but saving anything is paused. Payments, checkout pages and the API keep working.</span>
        </span>
        <input type="checkbox" checked={maintenance} onChange={(e) => setMaintenance(e.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-ink-200 transition-colors peer-checked:bg-red-600 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      </label>
      {maintenance ? (
        <Field label="Maintenance message (optional)" hint="Shown in a red bar on every dashboard. “Payments keep working.” is added after it.">
          {(id) => <Input id={id} name="maintenanceMessage" defaultValue={value.maintenanceMessage} maxLength={300} placeholder="We're upgrading ImaraPay until 22:00 EAT." />}
        </Field>
      ) : null}
    </SettingsCard>
  );
};

const SignupsForm = ({ value, onSave }: { value: Signups; onSave: (b: object) => Promise<void> }) => {
  const [open, setOpen] = useState(value.open);
  return (
    <SettingsCard title="Sign-ups" description="Whether new businesses can create an account from the website." saved={value} onSubmit={() => onSave({ open })}>
      <label className="flex cursor-pointer items-start justify-between gap-6 rounded-xl border border-ink-200 p-4">
        <span>
          <span className="block text-sm font-semibold text-ink-900">Allow new sign-ups</span>
          <span className="mt-0.5 block text-sm text-ink-500">
            {open ? "Anyone can register a business. It starts in test mode until you verify it." : "The sign-up form is refused with a note to contact support. Staff can still add businesses in All merchants."}
          </span>
        </span>
        <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-ink-200 transition-colors peer-checked:bg-brand-600 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      </label>
      {!open ? <Alert tone="amber">Sign-ups are paused once you save. Businesses already registered aren&apos;t affected.</Alert> : null}
    </SettingsCard>
  );
};

const SystemInfo = ({ system }: { system: System }) => {
  const rows: [string, ReactNode, ("ok" | "warn")?][] = [
    ["Environment", <span key="e" className="capitalize">{system.environment}</span>, system.environment === "production" ? "ok" : "warn"],
    ["Database", system.database, "ok"],
    ["Encryption key", system.encryption === "ok" ? "Set (CREDENTIALS_KEY)" : "Missing: gateway keys and the email password can't be saved", system.encryption === "ok" ? "ok" : "warn"],
    ["Email delivery", system.emailDelivery === "smtp" ? "Sending" : "Save only (not sent)", system.emailDelivery === "smtp" ? "ok" : "warn"],
    ["Gateways", `${system.gateways.active} active · ${system.gateways.live} live`, system.gateways.live ? "ok" : "warn"],
    ["Dashboard address", system.panelUrl],
    ["API address", system.apiUrl ?? "Not set (API_PUBLIC_URL)"],
    ["Website", system.websiteUrl ?? "Not set (WEBSITE_ORIGIN)"],
    ["Server", `Node ${system.node} · running since ${formatDate(system.startedAt, true)}`],
  ];
  return (
    <SettingsCard title="System" description="Read only. These come from the server and its .env file; change them there and restart.">
      <dl className="-my-2 divide-y divide-ink-100 text-sm">
        {rows.map(([k, v, state]) => (
          <div key={k} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
            <dt className="text-ink-500">{k}</dt>
            <dd className="flex items-center gap-2 text-right font-medium text-ink-900">
              {state ? <span className={`h-2 w-2 rounded-full ${state === "ok" ? "bg-brand-500" : "bg-amber-400"}`} /> : null}
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </SettingsCard>
  );
};
