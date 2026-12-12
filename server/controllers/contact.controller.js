import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { contactSchema } from "../validators/contact.validator.js";
import { audit } from "../utils/audit.js";

// Website contact messages: the public form, and the admin console's Messages page.

const STATUSES = ["new", "in_progress", "done"];

const toMessage = (m) => ({
  id: m.id,
  first_name: m.firstName,
  last_name: m.lastName,
  email: m.email,
  company: m.company,
  country: m.country,
  volume: m.volume,
  message: m.message,
  status: m.status,
  staff_note: m.staffNote,
  assigned_to: m.assignedTo,
  assigned_name: m.assignee?.fullName ?? null,
  created_at: m.createdAt,
  updated_at: m.updatedAt,
});

// POST /public/contact — from the website. Errors use { error: { message } }, which the site reads.
export const submitContact = asyncHandler(async (req, res) => {
  const parsed = contactSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return res.status(400).json({ error: { message: first?.message ?? "Check the form and try again.", fields: parsed.error.flatten().fieldErrors } });
  }
  const b = parsed.data;
  // A filled-in honeypot means a bot: say thanks, keep nothing.
  if (b.website) return res.status(201).json({ ok: true });

  await prisma.contactMessage.create({
    data: { firstName: b.first_name, lastName: b.last_name, email: b.email, company: b.company ?? null, country: b.country ?? null, volume: b.volume ?? null, message: b.message, ip: req.ip ?? null },
  });
  res.status(201).json({ ok: true });
});

// GET /admin/messages?status=new&q=
export const getMessages = asyncHandler(async (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : undefined;
  const q = String(req.query.q ?? "").trim();
  const like = { contains: q, mode: "insensitive" };
  const where = {
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ firstName: like }, { lastName: like }, { email: like }, { company: like }, { message: like }] } : {}),
  };

  const [rows, counts] = await Promise.all([
    prisma.contactMessage.findMany({ where, include: { assignee: { select: { fullName: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.contactMessage.groupBy({ by: ["status"], _count: true }),
  ]);
  res.status(200).json({ data: rows.map(toMessage), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
});

// PATCH /admin/messages/:id — status, internal note, assign to me / unassign.
export const updateMessage = asyncHandler(async (req, res) => {
  const found = await prisma.contactMessage.findUnique({ where: { id: req.params.id } });
  if (!found) {
    res.status(404);
    throw new Error("Message not found");
  }
  const { status, staff_note, assign_to_me } = req.body;
  const data = {
    ...(status ? { status } : {}),
    ...(staff_note !== undefined ? { staffNote: staff_note || null } : {}),
    ...(assign_to_me === true ? { assignedTo: req.user.id } : {}),
    ...(assign_to_me === false && found.assignedTo === req.user.id ? { assignedTo: null } : {}),
  };
  // Picking up a new message moves it to "in progress".
  if (assign_to_me === true && found.status === "new" && !status) data.status = "in_progress";

  const m = await prisma.contactMessage.update({ where: { id: found.id }, data, include: { assignee: { select: { fullName: true } } } });
  res.status(200).json(toMessage(m));
});

// DELETE /admin/messages/:id (super admin)
export const deleteMessage = asyncHandler(async (req, res) => {
  const found = await prisma.contactMessage.findUnique({ where: { id: req.params.id }, select: { id: true, email: true } });
  if (!found) {
    res.status(404);
    throw new Error("Message not found");
  }
  await prisma.contactMessage.delete({ where: { id: found.id } });
  await audit(req, { action: "message.deleted", target: found.id, details: { email: found.email } });
  res.status(204).end();
});
