// Shared tools for the tests.
//
// The tests start the real app on a free port and call it over HTTP, the same
// way the panel does. They use the database in .env, so every test email ends
// in TEST_DOMAIN and cleanup() removes those rows afterwards.
import fs from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import app from "../app.js";
import prisma from "../db/prisma.js";
import { UPLOAD_ROOT } from "../services/kyb.service.js";

export const TEST_DOMAIN = "@tests.imarapay.dev";
export const PASSWORD = "long-password-1";

let counter = 0;
// A new email every call, so tests never clash with each other or old data.
export const email = (name = "person") => `${name}.${Date.now()}.${++counter}${TEST_DOMAIN}`;

// Starts the app on a random free port. Returns its base URL and a stop function.
export const startServer = async () => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, stop: () => new Promise((resolve) => server.close(resolve)) };
};

// A tiny browser: remembers cookies between calls and sends the CSRF header,
// like the panel's lib/api.ts.
export const client = (base) => {
  const jar = {};

  const call = async (method, path, body) => {
    const headers = { origin: "http://localhost:3000" };
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers["content-type"] = "application/json";
    if (jar.imp_csrf) headers["x-csrf-token"] = jar.imp_csrf;
    headers.cookie = Object.entries(jar)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

    const res = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });

    const setCookies = res.headers.getSetCookie();
    for (const line of setCookies) {
      const [pair] = line.split(";");
      const [name, ...rest] = pair.split("=");
      if (/Expires=Thu, 01 Jan 1970/i.test(line)) delete jar[name];
      else jar[name] = rest.join("=");
    }

    const type = res.headers.get("content-type") ?? "";
    const parsed = type.includes("application/json") ? await res.json().catch(() => null) : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: parsed, setCookies, headers: res.headers };
  };

  return {
    jar,
    get: (path) => call("GET", path),
    post: (path, body) => call("POST", path, body),
    patch: (path, body) => call("PATCH", path, body),
    put: (path, body) => call("PUT", path, body),
    delete: (path, body) => call("DELETE", path, body),
  };
};

// Puts a staff user straight into the database (there's no open sign-up for staff).
export const createStaff = async ({ role = "super_admin", status = "active" } = {}) =>
  prisma.user.create({
    data: {
      fullName: "Test Staff",
      email: email("staff"),
      passwordHash: await bcrypt.hash(PASSWORD, 4), // low cost: tests stay fast
      role,
      status,
    },
  });

// A client already signed in as a new staff member with this role.
export const signedInStaff = async (base, role = "super_admin") => {
  const staff = await createStaff({ role });
  const api = client(base);
  const res = await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`staff sign-in failed: ${res.status}`);
  return Object.assign(api, { staff });
};

// A client signed up as the owner of a new business. Returns { api, merchant, owner }.
export const signedUpBusiness = async (base, overrides) => {
  const api = client(base);
  const body = newBusiness(overrides);
  const res = await api.post("/panel/auth/register", body);
  if (res.status !== 201) throw new Error(`sign-up failed: ${res.status} ${JSON.stringify(res.body)}`);
  // Click the confirmation link, like a real owner (verified: false leaves it unconfirmed).
  if (overrides?.verified !== false) {
    const { token } = await linkFromLatestEmail(body.owner.email);
    if ((await api.post("/panel/auth/verify-email", { token })).status !== 200) throw new Error("email confirmation failed");
  }
  return { api, merchant: res.body.merchant, owner: res.body.user, email: body.owner.email };
};

// A valid sign-up body for POST /panel/auth/register.
export const newBusiness = ({ verified, ...overrides } = {}) => ({
  legalName: "Test Shop Ltd",
  country: "SO",
  businessType: "company",
  owner: { fullName: "Test Owner", email: email("owner"), password: PASSWORD },
  ...overrides,
});

// Removes everything the tests created: businesses (with their users, keys, documents and
// payout accounts), uploaded files, staff, one-time links, emails and audit lines.
export const cleanup = async () => {
  const people = await prisma.merchantUser.findMany({
    where: { email: { endsWith: TEST_DOMAIN } },
    select: { id: true, merchantId: true },
  });
  const staff = await prisma.user.findMany({ where: { email: { endsWith: TEST_DOMAIN } }, select: { id: true } });
  const merchantIds = [...new Set(people.map((p) => p.merchantId))];
  const personIds = [...people.map((p) => p.id), ...staff.map((s) => s.id)];

  await prisma.auditLog.deleteMany({ where: { OR: [{ merchantId: { in: merchantIds } }, { actorId: { in: personIds } }] } });
  await prisma.authToken.deleteMany({ where: { userId: { in: personIds } } });
  await prisma.emailOutbox.deleteMany({ where: { OR: [{ toEmail: { endsWith: TEST_DOMAIN } }, { merchantId: { in: merchantIds } }] } });
  await prisma.contactMessage.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
  await prisma.reconRun.deleteMany({ where: { providerCode: { startsWith: "tgw_" } } }); // reconciliations hold on to payments
  await prisma.payout.deleteMany({ where: { merchantId: { in: merchantIds } } }); // payouts hold on to the business too
  await prisma.refund.deleteMany({ where: { merchantId: { in: merchantIds } } }); // refunds hold on to payments
  await prisma.balanceAdjustment.deleteMany({ where: { merchantId: { in: merchantIds } } });
  await prisma.transaction.deleteMany({ where: { OR: [{ merchantId: { in: merchantIds } }, { method: { startsWith: "tgw_" } }] } }); // payments first: a business with payments can't be deleted
  await prisma.merchant.deleteMany({ where: { id: { in: merchantIds } } });
  await prisma.provider.deleteMany({ where: { code: { startsWith: "tgw_" } } }); // test gateways, with their rates and prices
  await prisma.auditLog.deleteMany({ where: { target: { startsWith: "tgw_" } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
  await Promise.all(merchantIds.map((id) => fs.rm(path.join(UPLOAD_ROOT, id), { recursive: true, force: true })));
};

// A fresh test gateway code: lowercase, starts with "tgw_" so cleanup() finds it.
export const gatewayCode = () => `tgw_${Date.now().toString(36)}${++counter}`;

// The link inside the newest email sent to this address (tests read emails instead of an inbox).
export const linkFromLatestEmail = async (to) => {
  const mail = await prisma.emailOutbox.findFirst({ where: { toEmail: to }, orderBy: { createdAt: "desc" } });
  const url = mail?.textBody.match(/https?:\/\/\S+/)?.[0];
  return { mail, url, token: url ? new URL(url).searchParams.get("token") : null };
};

// Tiny but real files, so the upload checks (which read the first bytes) accept them.
export const files = {
  pdf: () => new Blob([Buffer.from("%PDF-1.4\n% test document\n%%EOF\n")], { type: "application/pdf" }),
  png: () => new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], { type: "image/png" }),
  fakePdf: () => new Blob([Buffer.from("MZ this is really a program")], { type: "application/pdf" }),
};

export const disconnect = () => prisma.$disconnect();
export { prisma };
