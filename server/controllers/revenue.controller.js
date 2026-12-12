import asyncHandler from "express-async-handler";
import { revenueReport } from "../services/revenue.service.js";

// GET /admin/revenue?mode=live&days=30 — fees, operator costs and profit (finance).
export const getRevenue = asyncHandler(async (req, res) => {
  const mode = req.query.mode === "test" ? "test" : "live";
  const days = Math.min(Math.max(Math.round(Number(req.query.days) || 30), 1), 366);
  res.status(200).json(await revenueReport({ mode, days }));
});
