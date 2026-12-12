import prisma from "../db/prisma.js";

// Writes one line to the audit log: who did what, to which business, from where.
// The actor comes from the request: req.user (staff) or req.member (merchant user).
// Pass `actor` to override, e.g. on sign-in before req.user is set.
//
//   await audit(req, { action: "merchant.approved", merchantId, details: { note } });
//
// Never throws: a failed audit write must not undo the action it describes.
export const audit = async (req, { action, merchantId = null, target = null, details = {}, actor } = {}) => {
  const who = actor ?? (req.user ? { type: "user", ...req.user } : req.member ? { type: "merchant_user", ...req.member } : { type: "system" });

  try {
    await prisma.auditLog.create({
      data: {
        actorType: who.type,
        actorId: who.id ?? null,
        actorName: who.fullName ?? null,
        action,
        merchantId,
        target,
        details,
        ip: req.ip ?? null,
      },
    });
  } catch (err) {
    console.error("audit log write failed:", action, err.message);
  }
};

// The shape the panel shows for an audit line.
export const toAuditRow = (row, merchantName = null) => ({
  id: Number(row.id),
  actorType: row.actorType,
  actorName: row.actorName,
  action: row.action,
  merchantId: row.merchantId,
  merchantName: merchantName ?? row.details?.merchantName ?? null,
  target: row.target,
  details: row.details,
  ip: row.ip,
  createdAt: row.createdAt,
});
