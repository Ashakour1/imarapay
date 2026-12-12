import nodemailer from "nodemailer";
import prisma from "../db/prisma.js";
import { getSettings } from "../services/settings.service.js";
import { decryptJson } from "./secrets.js";

// Sends email and keeps a copy of every message in the email_outbox table.
//
// How it's delivered is set in Admin › Settings › Email:
//   "smtp"     through the mail server saved there,
//   "env"      through SMTP_URL in .env (e.g. smtp://user:pass@smtp.example.com:587),
//   "log_only" not sent, only saved, so you can open it in Admin › Emails while testing.

// The mail server for these settings, or null when emails are only saved.
const transportFor = (e) => {
  if (e.mode === "smtp" && e.host) {
    const pass = e.passwordEnc ? decryptJson(e.passwordEnc).password : undefined;
    return nodemailer.createTransport({ host: e.host, port: e.port, secure: e.secure, auth: e.username ? { user: e.username, pass } : undefined, connectionTimeout: 15_000 });
  }
  if (e.mode === "env" && process.env.SMTP_URL) return nodemailer.createTransport(process.env.SMTP_URL);
  return null;
};

export const deliveryMode = async () => {
  const { email } = await getSettings();
  return transportFor(email) ? "smtp" : "log_only";
};

// The panel's address, for links in emails.
export const panelUrl = (path) => `${process.env.PANEL_ORIGIN || "http://localhost:3000"}${path}`;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// One simple layout for every email: a heading, a few paragraphs and an optional button.
const layout = ({ heading, paragraphs, rows, button }) => {
  const rowHtml = rows?.length
    ? `<tr><td style="padding:4px 0 16px"><table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eaeff5;border-radius:10px;border-collapse:separate">
${rows
  .map(
    ([label, value], i) => `<tr>
<td style="padding:12px 14px;font-size:13px;color:#607498;${i ? "border-top:1px solid #eaeff5" : ""}">${escapeHtml(label)}</td>
<td style="padding:12px 14px;font-size:14px;font-weight:bold;text-align:right;color:#1c2233;${i ? "border-top:1px solid #eaeff5" : ""}">${escapeHtml(value)}</td>
</tr>`,
  )
  .join("")}
</table></td></tr>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f6f8fb;font-family:Arial,Helvetica,sans-serif;color:#1c2233">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;color:#0f1e40;padding-bottom:4px">imara<span style="color:#14a858">Pay</span></td></tr>
<tr><td style="font-size:18px;font-weight:bold;padding:24px 0 8px">${escapeHtml(heading)}</td></tr>
${paragraphs.map((p) => `<tr><td style="font-size:15px;line-height:1.6;color:#3d4a64;padding-bottom:12px">${escapeHtml(p)}</td></tr>`).join("")}
${rowHtml}
${button ? `<tr><td style="padding:12px 0 20px"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#0f1e40;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${escapeHtml(button.label)}</a></td></tr>
<tr><td style="font-size:12px;color:#8195b2;word-break:break-all">Or paste this link into your browser: ${escapeHtml(button.url)}</td></tr>` : ""}
</table>
<!--footer-->
</td></tr></table></body></html>`;

  const text = [heading, "", ...paragraphs, ...(rows ?? []).map(([label, value]) => `${label}: ${value}`), ...(button ? ["", `${button.label}: ${button.url}`] : [])].join("\n");
  return { html, text };
};

// The emails the platform sends.
export const templates = {
  invite: ({ fullName, businessName, url }) => ({
    subject: `You're invited to ${businessName} on ImaraPay`,
    ...layout({
      heading: `Join ${businessName} on ImaraPay`,
      paragraphs: [`Hi ${fullName},`, `You've been given access to ${businessName}'s ImaraPay dashboard. Set your password to get started. This link works for 7 days.`],
      button: { label: "Set your password", url },
    }),
  }),
  password_reset: ({ fullName, url }) => ({
    subject: "Reset your ImaraPay password",
    ...layout({
      heading: "Reset your password",
      paragraphs: [`Hi ${fullName},`, "Someone asked to reset your ImaraPay password. If it was you, choose a new one below. This link works for 60 minutes.", "If it wasn't you, ignore this email: your password stays the same."],
      button: { label: "Choose a new password", url },
    }),
  }),
  kyb_approved: ({ fullName, businessName, url }) => ({
    subject: `${businessName} is verified`,
    ...layout({
      heading: "Your business is verified",
      paragraphs: [`Hi ${fullName},`, `Good news: ${businessName} is verified. You can now create live API keys and take real payments.`],
      button: { label: "Open your dashboard", url },
    }),
  }),
  test: ({ sentBy }) => ({
    subject: "ImaraPay test email",
    ...layout({
      heading: "Your email settings work",
      paragraphs: [`${sentBy} sent this test from Admin › Settings › Email.`, "If you can read it, ImaraPay can deliver emails to your users."],
    }),
  }),
  verify_email: ({ fullName, url }) => ({
    subject: "Confirm your email for ImaraPay",
    ...layout({
      heading: "Confirm your email",
      paragraphs: [`Hi ${fullName},`, "Tap the button to confirm this is your email address. This link works for 7 days.", "If you didn't create an ImaraPay account, ignore this email."],
      button: { label: "Confirm my email", url },
    }),
  }),
  password_changed: ({ fullName, url }) => ({
    subject: "Your ImaraPay password was changed",
    ...layout({
      heading: "Your password was changed",
      paragraphs: [`Hi ${fullName},`, "The password for your ImaraPay account was just changed, and other devices were signed out.", "If this wasn't you, reset your password now and tell your business owner."],
      button: { label: "Reset my password", url },
    }),
  }),
  receipt: ({ businessName, amount, method, reference, paymentId, date }) => ({
    subject: `Your receipt from ${businessName}`,
    ...layout({
      heading: `You paid ${amount}`,
      paragraphs: [`Thanks for your payment to ${businessName}.`, "Questions about your order? Contact them directly."],
      rows: [
        ["Paid to", businessName],
        ["Amount", amount],
        ["Date", date],
        ["Paid with", method],
        ...(reference ? [["Order", reference]] : []),
        ["Receipt", paymentId],
      ],
    }),
  }),
  refund_receipt: ({ businessName, amount, paymentId }) => ({
    subject: `${businessName} refunded you ${amount}`,
    ...layout({
      heading: `${amount} is on its way back`,
      paragraphs: [`${businessName} refunded your payment. It goes back to the wallet or card you paid with. Wallets usually show it within minutes; cards can take a few days.`],
      rows: [
        ["Refunded by", businessName],
        ["Amount", amount],
        ["Payment", paymentId],
      ],
    }),
  }),
  payout_paid: ({ fullName, amount, account, reference, url }) => ({
    subject: `Payout sent: ${amount}`,
    ...layout({
      heading: "Your payout was sent",
      paragraphs: [`Hi ${fullName},`, `We sent ${amount} to ${account}.`, ...(reference ? [`Transfer reference: ${reference}`] : [])],
      button: { label: "See your balance", url },
    }),
  }),
  payout_rejected: ({ fullName, amount, reason, url }) => ({
    subject: `Payout not sent: ${amount}`,
    ...layout({
      heading: "We couldn't send your payout",
      paragraphs: [`Hi ${fullName},`, `Your payout of ${amount} wasn't sent. The money is back in your balance.`, `Reason: ${reason || "not given"}`],
      button: { label: "See your balance", url },
    }),
  }),
  merchant_suspended: ({ fullName, businessName, reason }) => ({
    subject: `${businessName} is suspended on ImaraPay`,
    ...layout({
      heading: "Your account is suspended",
      paragraphs: [`Hi ${fullName},`, `${businessName} can't take live payments for now, and its live API keys were turned off.`, ...(reason ? [`Reason: ${reason}`] : []), "Reply to this email or contact support to sort it out."],
    }),
  }),
  merchant_reactivated: ({ fullName, businessName, url }) => ({
    subject: `${businessName} is active again`,
    ...layout({
      heading: "Your account is active again",
      paragraphs: [`Hi ${fullName},`, `${businessName} can take payments again. Create new live API keys in your dashboard: the old ones stay off.`],
      button: { label: "Open your dashboard", url },
    }),
  }),
  staff_alert: ({ fullName, heading, body, url }) => ({
    subject: heading,
    ...layout({ heading, paragraphs: [`Hi ${fullName},`, body], button: { label: "Open the admin console", url } }),
  }),
  kyb_rejected: ({ fullName, businessName, note, url }) => ({
    subject: `${businessName}: verification needs changes`,
    ...layout({
      heading: "Your documents need changes",
      paragraphs: [`Hi ${fullName},`, `We couldn't verify ${businessName} yet. Our reviewer's note:`, note || "Please check your documents and upload new copies.", "Upload new copies and submit them again."],
      button: { label: "Update your documents", url },
    }),
  }),
};

// Saves the email, then delivers it if a mail server is set up.
// Never throws: a failed email mustn't undo the action that triggered it.
export const sendEmail = async ({ to, template, data, merchantId = null }) => {
  const { company, email } = await getSettings();
  const message = templates[template](data);

  // Every email ends with who sent it and where to get help.
  const contact = [company.supportEmail, company.supportPhone].filter(Boolean).join(" · ");
  const footer = `<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.6;color:#8195b2;text-align:center">${escapeHtml(company.platformName)} by ${escapeHtml(company.legalName)}${contact ? `<br>Questions? ${escapeHtml(contact)}` : ""}</p>`;
  const html = message.html.replace("<!--footer-->", footer);
  const text = [message.text, "", "—", `${company.platformName} by ${company.legalName}`, ...(contact ? [`Questions? ${contact}`] : [])].join("\n");

  let transport = null;
  try {
    transport = transportFor(email);
  } catch (err) {
    console.error("email settings unreadable:", err.message); // e.g. the password was saved with another CREDENTIALS_KEY
  }

  const row = await prisma.emailOutbox.create({
    data: { toEmail: to, subject: message.subject, template, html, textBody: text, merchantId, status: transport ? "pending" : "logged" },
  });

  if (!transport) return row;

  const from = email.mode === "smtp" ? { name: email.fromName, address: email.fromAddress } : process.env.EMAIL_FROM || `${email.fromName} <${email.fromAddress}>`;
  try {
    await transport.sendMail({ from, to, subject: message.subject, html, text, ...(email.mode === "smtp" && email.replyTo ? { replyTo: email.replyTo } : {}) });
    return prisma.emailOutbox.update({ where: { id: row.id }, data: { status: "sent", sentAt: new Date(), attempts: 1 } });
  } catch (err) {
    console.error("email failed:", template, to, err.message);
    return prisma.emailOutbox.update({ where: { id: row.id }, data: { status: "failed", attempts: 1, error: err.message.slice(0, 500) } });
  }
};
