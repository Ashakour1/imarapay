import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { getSettings, saveSettings } from "../services/settings.service.js";
import { settingsSchemas } from "../validators/settings.validator.js";
import { audit } from "../utils/audit.js";
import { deliveryMode, sendEmail } from "../utils/email.js";
import { encryptJson } from "../utils/secrets.js";

const startedAt = new Date();

// What the panel may see of a section: never the email password, only whether one is saved.
const shown = (section, value) => {
  if (section !== "email") return value;
  const { passwordEnc, ...rest } = value;
  return { ...rest, passwordSet: Boolean(passwordEnc), envAvailable: Boolean(process.env.SMTP_URL) };
};

// Read-only facts about the running system, for the System tab.
const systemInfo = async () => {
  let encryption = "ok";
  try {
    encryptJson({ check: true });
  } catch {
    encryption = "missing";
  }
  const [[db], gateways, live] = await Promise.all([
    prisma.$queryRaw`select version() as version`,
    prisma.provider.count({ where: { status: "active" } }),
    prisma.provider.count({ where: { status: "active", liveEnabled: true } }),
  ]);
  return {
    environment: process.env.NODE_ENV || "development",
    panelUrl: process.env.PANEL_ORIGIN || "http://localhost:3000",
    apiUrl: process.env.API_PUBLIC_URL || null,
    websiteUrl: process.env.WEBSITE_ORIGIN || null,
    database: String(db.version).split(" ").slice(0, 2).join(" "), // "PostgreSQL 17.2"
    encryption,
    emailDelivery: await deliveryMode(),
    gateways: { active: gateways, live },
    node: process.version,
    startedAt,
  };
};

// GET /admin/settings — every section, and facts about the system.
export const getSystemSettings = asyncHandler(async (req, res) => {
  const all = await getSettings();
  res.status(200).json({
    ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, shown(k, v)])),
    system: await systemInfo(),
  });
});

// PATCH /admin/settings/:section — saves the fields sent; the rest stay as they are.
export const updateSystemSettings = asyncHandler(async (req, res) => {
  const { section } = req.params;
  const schema = Object.hasOwn(settingsSchemas, section) ? settingsSchemas[section] : null;
  if (!schema) {
    res.status(404);
    throw new Error("Unknown settings section");
  }

  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Invalid input", fields: parsed.error.flatten().fieldErrors });
  // A new email password is saved encrypted; an empty one keeps the saved password.
  const { password, ...changes } = parsed.data;
  if (password) changes.passwordEnc = encryptJson({ password });

  if (section === "email") {
    const next = { ...(await getSettings()).email, ...changes };
    if (next.mode === "smtp" && !next.host) return res.status(400).json({ error: "Invalid input", fields: { host: ["Enter the mail server's address"] } });
  }

  const saved = await saveSettings(section, changes, req.user.fullName);
  // The audit log names the fields changed, never their values (one may be a password).
  await audit(req, { action: "settings.updated", target: section, details: { section, changed: Object.keys(parsed.data) } });
  res.status(200).json(shown(section, saved));
});

// POST /admin/settings/email/test { to } — sends a test email with the saved settings.
export const sendTestEmail = asyncHandler(async (req, res) => {
  const row = await sendEmail({ to: req.body.to, template: "test", data: { sentBy: req.user.fullName } });
  await audit(req, { action: "settings.test_email", target: "email", details: { to: req.body.to, status: row.status } });
  res.status(200).json({ status: row.status, error: row.error ?? null });
});
