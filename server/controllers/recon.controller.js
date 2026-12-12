import asyncHandler from "express-async-handler";
import { ReconError, STATES, closeRun, deleteRun, getRun, listRuns, markItems, refreshRun, reopenRun, startRun, updateRun } from "../services/recon.service.js";
import { audit } from "../utils/audit.js";

// Manual reconciliation, for finance: /admin/reconciliation.

// Turns a ReconError into the right status code; anything else goes to the error handler.
const run = (fn) =>
  asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (!(err instanceof ReconError)) throw err;
      res.status(err.status).json({ error: err.message });
    }
  });

// GET /admin/reconciliation?mode=live&status=open
export const getReconRuns = run(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  const status = req.query.status === "open" || req.query.status === "closed" ? req.query.status : undefined;
  res.status(200).json(await listRuns({ mode, status }));
});

// POST /admin/reconciliation — start checking one gateway, day and currency.
export const createReconRun = run(async (req, res) => {
  const { provider, mode, currency, day } = req.body;
  const r = await startRun({ providerCode: provider, mode, currency, day, userId: req.user.id });
  if (r.created) await audit(req, { action: "recon.started", target: r.id, details: { provider, mode, currency, day, payments: r.payments } });
  res.status(r.created ? 201 : 200).json(r);
});

// GET /admin/reconciliation/:id?state=unchecked
export const getReconRun = run(async (req, res) => {
  const state = STATES.includes(req.query.state) ? req.query.state : undefined;
  res.status(200).json(await getRun(req.params.id, { state }));
});

// PATCH /admin/reconciliation/:id — the operator's total and count for the day.
export const updateReconRun = run(async (req, res) => {
  await updateRun(req.params.id, req.body);
  await audit(req, { action: "recon.operator_total", target: req.params.id, details: req.body });
  res.status(200).json(await getRun(req.params.id));
});

// POST /admin/reconciliation/:id/items — mark payments confirmed / missing / amount differs / unchecked.
export const markReconItems = run(async (req, res) => {
  const { ids, state, operatorAmount, note } = req.body;
  const count = await markItems(req.params.id, { ids, state, operatorAmount, note, userId: req.user.id });
  if (state === "missing" || state === "amount_differs") await audit(req, { action: `recon.${state}`, target: req.params.id, details: { ids, operatorAmount, note } });
  res.status(200).json({ updated: count });
});

// POST /admin/reconciliation/:id/refresh — pull in payments that settled after the run started.
export const refreshReconRun = run(async (req, res) => {
  res.status(200).json({ added: await refreshRun(req.params.id) });
});

// POST /admin/reconciliation/:id/close
export const closeReconRun = run(async (req, res) => {
  const r = await closeRun(req.params.id, { note: req.body.note, userId: req.user.id });
  await audit(req, { action: "recon.closed", target: req.params.id, details: { note: req.body.note ?? null, ...r } });
  res.status(200).json(await getRun(req.params.id));
});

// POST /admin/reconciliation/:id/reopen (super admin)
export const reopenReconRun = run(async (req, res) => {
  await reopenRun(req.params.id);
  await audit(req, { action: "recon.reopened", target: req.params.id });
  res.status(200).json(await getRun(req.params.id));
});

// DELETE /admin/reconciliation/:id (super admin) — payments aren't touched.
export const deleteReconRun = run(async (req, res) => {
  const r = await deleteRun(req.params.id);
  await audit(req, { action: "recon.deleted", target: req.params.id, details: { provider: r.providerCode, day: r.day, currency: r.currency, mode: r.mode } });
  res.status(204).end();
});
