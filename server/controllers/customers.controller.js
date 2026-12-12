import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { newId } from "../utils/ids.js";
import { hashPhone, maskPhone, normalizePhone } from "../utils/phone.js";
import { encryptJson } from "../utils/secrets.js";

// Customers of a business: /panel/customers. A profile is made the first time a phone pays, or by hand here.

const PAID = ["succeeded", "refunded", "partially_refunded"];

const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, publicCode: code });
};

const modeOf = (req) => (req.query.mode === "live" ? "live" : "test");

// Payments, total paid after refunds (per currency) and last payment, for each customer id.
const statsFor = async (ids) => {
  const rows = ids.length
    ? await prisma.transaction.groupBy({
        by: ["customerId", "currency"],
        where: { customerId: { in: ids }, status: { in: PAID } },
        _sum: { amount: true, amountRefunded: true },
        _count: { _all: true },
        _max: { createdAt: true },
      })
    : [];
  const stats = new Map(ids.map((id) => [id, { payments: 0, total_paid: {}, last_payment_at: null }]));
  for (const r of rows) {
    const s = stats.get(r.customerId);
    s.payments += r._count._all;
    s.total_paid[r.currency] = Number(r._sum.amount ?? 0n) - Number(r._sum.amountRefunded ?? 0n);
    if (!s.last_payment_at || r._max.createdAt > s.last_payment_at) s.last_payment_at = r._max.createdAt;
  }
  return stats;
};

const toCustomer = (c, stats) => ({
  id: c.id,
  object: "customer",
  mode: c.mode,
  name: c.name,
  email: c.email,
  phone: c.phoneMasked,
  metadata: c.metadata ?? {},
  created_at: c.createdAt,
  stats: stats?.get(c.id),
});

const withStats = async (rows) => {
  const stats = await statsFor(rows.map((c) => c.id));
  return rows.map((c) => toCustomer(c, stats));
};

const findOwn = async (req) => {
  const c = await prisma.customer.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });
  if (!c) fail(404, "not_found", "Customer not found");
  return c;
};

const phoneFields = (merchantId, input) => {
  const phone = normalizePhone(input);
  if (!phone) fail(400, "invalid_phone", "Enter the phone number with the country code, like +252 61 234 5678.");
  return { phoneMasked: maskPhone(phone), phoneEnc: encryptJson({ phone }), phoneHash: hashPhone(merchantId, phone) };
};

const saveOrExplain = (work) =>
  work.catch((e) => {
    if (e.code === "P2002") fail(409, "customer_exists", "A customer with this phone number already exists.");
    throw e;
  });

// GET /panel/customers?mode=test&q=&limit=&starting_after=
export const getCustomers = asyncHandler(async (req, res) => {
  const merchantId = req.merchant.id;
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const q = String(req.query.q ?? "").trim();
  const phone = normalizePhone(q);
  const last4 = q.replace(/\D/g, "").slice(-4);

  let where = {
    merchantId,
    mode: modeOf(req),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { id: { contains: q } },
            ...(phone ? [{ phoneHash: hashPhone(merchantId, phone) }] : []),
            ...(last4.length === 4 ? [{ phoneMasked: { endsWith: last4 } }] : []),
          ],
        }
      : {}),
  };
  if (req.query.starting_after) {
    const after = await prisma.customer.findFirst({ where: { merchantId, id: String(req.query.starting_after) } });
    if (after) where = { ...where, createdAt: { lt: after.createdAt } };
  }

  const rows = await prisma.customer.findMany({ where, orderBy: { createdAt: "desc" }, take: limit + 1 });
  res.status(200).json({ data: await withStats(rows.slice(0, limit)), hasMore: rows.length > limit });
});

// GET /panel/customers/summary?mode=test — counts for the page header and the top 5 by money paid.
export const getCustomerSummary = asyncHandler(async (req, res) => {
  const merchantId = req.merchant.id;
  const mode = modeOf(req);
  const paid = { merchantId, mode, status: { in: PAID }, customerId: { not: null } };

  const [total, new30d, payers, top] = await Promise.all([
    prisma.customer.count({ where: { merchantId, mode } }),
    prisma.customer.count({ where: { merchantId, mode, createdAt: { gte: new Date(Date.now() - 30 * 86400000) } } }),
    prisma.transaction.groupBy({ by: ["customerId"], where: paid, _count: { _all: true } }),
    prisma.transaction.groupBy({ by: ["customerId", "currency"], where: paid, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } }, take: 5 }),
  ]);

  const ids = [...new Set(top.map((t) => t.customerId))];
  const found = await prisma.customer.findMany({ where: { id: { in: ids } } });
  const ordered = ids.map((id) => found.find((c) => c.id === id)).filter(Boolean);

  res.status(200).json({
    total,
    new30d,
    paying: payers.length,
    returning: payers.filter((p) => p._count._all > 1).length,
    top: await withStats(ordered),
  });
});

// GET /panel/customers/:id
export const getCustomer = asyncHandler(async (req, res) => {
  const [c] = await withStats([await findOwn(req)]);
  res.status(200).json(c);
});

// POST /panel/customers?mode=test { name, email, phone }
export const createCustomer = asyncHandler(async (req, res) => {
  if (req.member.role === "viewer") fail(403, "forbidden", "Viewers can't add customers.");
  const { name, email, phone } = req.body;
  if (!name && !email && !phone) fail(400, "empty_customer", "Add a name, email or phone number.");

  const c = await saveOrExplain(
    prisma.customer.create({
      data: { id: newId("cus"), merchantId: req.merchant.id, mode: modeOf(req), name: name ?? null, email: email ?? null, ...(phone ? phoneFields(req.merchant.id, phone) : {}) },
    }),
  );
  const [shown] = await withStats([c]);
  res.status(201).json(shown);
});

// PATCH /panel/customers/:id { name, email, phone } — an empty phone keeps the old one.
export const updateCustomer = asyncHandler(async (req, res) => {
  if (req.member.role === "viewer") fail(403, "forbidden", "Viewers can't edit customers.");
  const c = await findOwn(req);
  const { name, email, phone } = req.body;

  const saved = await saveOrExplain(
    prisma.customer.update({
      where: { id: c.id },
      data: { ...(name !== undefined ? { name } : {}), ...(email !== undefined ? { email } : {}), ...(phone ? phoneFields(req.merchant.id, phone) : {}) },
    }),
  );
  const [shown] = await withStats([saved]);
  res.status(200).json(shown);
});

// DELETE /panel/customers/:id — payments stay, without the link to the profile.
export const deleteCustomer = asyncHandler(async (req, res) => {
  if (!["owner", "admin"].includes(req.member.role)) fail(403, "forbidden", "Only the owner or an admin can delete customers.");
  const c = await findOwn(req);
  await prisma.customer.delete({ where: { id: c.id } });
  res.status(204).end();
});
