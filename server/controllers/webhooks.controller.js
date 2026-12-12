import asyncHandler from "express-async-handler";
import prisma from "../db/prisma.js";
import { EVENT_TYPES, deliver, newSecret, toDelivery, toEndpoint } from "../services/webhooks.service.js";
import { audit } from "../utils/audit.js";
import { newId } from "../utils/ids.js";
import { decryptJson, encryptJson } from "../utils/secrets.js";

// The business's webhook endpoints: /panel/webhooks. Owners, admins and developers (not viewers).

const notViewer = (req, res) => {
  if (req.member.role === "viewer") {
    res.status(403);
    throw new Error("Viewers can't manage webhooks");
  }
};

const findEndpoint = async (req, res) => {
  notViewer(req, res);
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, merchantId: req.merchant.id } });
  if (!endpoint) {
    res.status(404);
    throw new Error("Endpoint not found");
  }
  return endpoint;
};

// Live endpoints must be public https addresses, so ImaraPay can't be pointed at its own network.
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|\[?f[cd])/i;
const checkUrl = (res, url, mode) => {
  const u = new URL(url);
  if (mode === "live" && (u.protocol !== "https:" || PRIVATE_HOST.test(u.hostname))) {
    res.status(400);
    throw new Error("Live endpoints must be a public https:// address");
  }
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// GET /panel/webhooks
export const getWebhooks = asyncHandler(async (req, res) => {
  notViewer(req, res);
  const endpoints = await prisma.webhookEndpoint.findMany({ where: { merchantId: req.merchant.id }, orderBy: { createdAt: "asc" } });
  const counts = await prisma.webhookDelivery.groupBy({
    by: ["endpointId", "status"],
    where: { endpointId: { in: endpoints.map((e) => e.id) }, createdAt: { gte: new Date(Date.now() - WEEK_MS) } },
    _count: { _all: true },
  });
  const count = (id, status) => counts.find((c) => c.endpointId === id && c.status === status)?._count._all ?? 0;

  res.status(200).json({
    data: endpoints.map((e) => toEndpoint(e, { sent_7d: count(e.id, "succeeded"), failed_7d: count(e.id, "failed"), retrying: count(e.id, "pending") })),
    event_types: EVENT_TYPES,
  });
});

// POST /panel/webhooks { url, mode, description?, events }
export const createWebhook = asyncHandler(async (req, res) => {
  notViewer(req, res);
  const { url, mode, description, events } = req.body;
  checkUrl(res, url, mode);

  if ((await prisma.webhookEndpoint.count({ where: { merchantId: req.merchant.id, mode } })) >= 10) {
    res.status(400);
    throw new Error("You can have up to 10 endpoints in each mode");
  }

  const secret = newSecret();
  const endpoint = await prisma.webhookEndpoint.create({
    data: { id: newId("we"), merchantId: req.merchant.id, mode, url, description: description ?? null, events, secretEnc: encryptJson({ secret }) },
  });

  await audit(req, { action: "webhook.created", merchantId: req.merchant.id, target: endpoint.id, details: { url, mode } });
  res.status(201).json({ ...toEndpoint(endpoint), secret }); // shown now; it can be revealed again later
});

// GET /panel/webhooks/:id — the endpoint and its last 50 deliveries
export const getWebhook = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  const deliveries = await prisma.webhookDelivery.findMany({ where: { endpointId: endpoint.id }, orderBy: { createdAt: "desc" }, take: 50 });
  res.status(200).json({ endpoint: toEndpoint(endpoint), deliveries: deliveries.map(toDelivery) });
});

// PATCH /panel/webhooks/:id { url?, description?, events?, enabled? }
export const updateWebhook = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  if (req.body.url) checkUrl(res, req.body.url, endpoint.mode);

  const updated = await prisma.webhookEndpoint.update({ where: { id: endpoint.id }, data: req.body });
  await audit(req, { action: "webhook.updated", merchantId: req.merchant.id, target: endpoint.id, details: req.body });
  res.status(200).json(toEndpoint(updated));
});

// DELETE /panel/webhooks/:id — its delivery history goes too
export const deleteWebhook = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  await prisma.webhookEndpoint.delete({ where: { id: endpoint.id } });
  await audit(req, { action: "webhook.deleted", merchantId: req.merchant.id, target: endpoint.id, details: { url: endpoint.url } });
  res.status(200).json({ message: "Endpoint deleted" });
});

// GET /panel/webhooks/:id/secret
export const revealWebhookSecret = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  res.status(200).json({ secret: decryptJson(endpoint.secretEnc).secret });
});

// POST /panel/webhooks/:id/roll-secret — the old secret stops working at once
export const rollWebhookSecret = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  const secret = newSecret();
  await prisma.webhookEndpoint.update({ where: { id: endpoint.id }, data: { secretEnc: encryptJson({ secret }) } });
  await audit(req, { action: "webhook.secret_rolled", merchantId: req.merchant.id, target: endpoint.id });
  res.status(200).json({ secret });
});

// POST /panel/webhooks/:id/test — sends a "ping" event now and answers with how it went
export const testWebhook = asyncHandler(async (req, res) => {
  const endpoint = await findEndpoint(req, res);
  const row = await prisma.webhookDelivery.create({
    data: { id: newId("wd"), endpointId: endpoint.id, eventId: newId("evt"), eventType: "ping", eventData: { object: { message: "Test event from the ImaraPay dashboard" } } },
  });
  res.status(200).json(toDelivery(await deliver(row.id)));
});

// POST /panel/webhook-deliveries/:id/retry — send again now (also restarts a failed one)
export const retryDelivery = asyncHandler(async (req, res) => {
  notViewer(req, res);
  const found = await prisma.webhookDelivery.findFirst({ where: { id: req.params.id, endpoint: { merchantId: req.merchant.id } } });
  if (!found) {
    res.status(404);
    throw new Error("Delivery not found");
  }
  await prisma.webhookDelivery.update({ where: { id: found.id }, data: { status: "pending", nextAttemptAt: new Date(), ...(found.status === "failed" ? { attempts: 0 } : {}) } });
  res.status(200).json(toDelivery(await deliver(found.id)));
});
