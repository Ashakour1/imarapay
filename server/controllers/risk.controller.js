import asyncHandler from "express-async-handler";
import { riskOverview } from "../services/risk.service.js";

// GET /admin/risk?mode=live&days=7 — flagged payments and daily limits in use, for the Risk page.
export const getRisk = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  const days = Math.min(Math.max(Math.round(Number(req.query.days) || 7), 1), 90);
  res.status(200).json(await riskOverview({ mode, days }));
});
