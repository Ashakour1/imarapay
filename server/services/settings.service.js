import prisma from "../db/prisma.js";

// The system settings ImaraPay staff change in Admin › Settings.
// Each section is one row in the settings table; anything not saved yet uses these defaults.
export const DEFAULTS = {
  company: {
    platformName: "ImaraPay",
    legalName: "Imara Financial Technologies",
    supportEmail: "support@getimarapay.com",
    supportPhone: "",
    website: "https://getimarapay.com",
  },
  email: {
    // "log_only": emails are only saved (open them in Admin › Emails). "smtp": sent through the server below.
    // "env": sent through SMTP_URL in .env (the default when it's set and nothing is saved here).
    mode: process.env.SMTP_URL ? "env" : "log_only",
    host: "",
    port: 587,
    secure: false, // true for port 465 (TLS from the start); false uses STARTTLS
    username: "",
    passwordEnc: null, // encrypted with CREDENTIALS_KEY, never sent to the panel
    fromName: "ImaraPay",
    fromAddress: "no-reply@getimarapay.com",
    replyTo: "",
  },
  payments: {
    checkoutHours: 24, // how long a hosted checkout page stays open
    defaultIntegrations: ["api", "hosted_checkout", "payment_links"], // what a new business can use
    // Staff refunds and balance changes above this (smallest unit, per currency) wait for a second staff member.
    // A currency not listed always needs a second approval.
    approvalAbove: { USD: 10_000, KES: 1_000_000 }, // $100, KES 10,000
  },
  notices: {
    announcement: "", // shown at the top of every business dashboard while set
    tone: "info", // info, warning
    maintenance: false, // true: business dashboards are read-only (payments and the API keep working)
    maintenanceMessage: "",
  },
  signups: {
    open: true, // false: the website's sign-up form is refused (staff can still add businesses)
  },
};

// Read often (every email, checkout and sign-up), changed rarely: keep a copy for 30 seconds.
const KEEP_MS = 30_000;
let cache = null;
let loadedAt = 0;

export const getSettings = async () => {
  if (cache && Date.now() - loadedAt < KEEP_MS) return cache;
  const rows = await prisma.setting.findMany();
  const saved = Object.fromEntries(rows.map((r) => [r.key, r]));
  cache = Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, defaults]) => [key, { ...defaults, ...(saved[key]?.value ?? {}), updatedBy: saved[key]?.updatedBy ?? null, updatedAt: saved[key]?.updatedAt ?? null }]),
  );
  loadedAt = Date.now();
  return cache;
};

// Saves changes to one section, keeping the fields not sent.
export const saveSettings = async (section, changes, by) => {
  const { updatedBy, updatedAt, ...current } = (await getSettings())[section];
  const value = { ...current, ...changes };
  await prisma.setting.upsert({ where: { key: section }, create: { key: section, value, updatedBy: by }, update: { value, updatedBy: by } });
  cache = null;
  return (await getSettings())[section];
};
