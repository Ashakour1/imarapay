import crypto from "node:crypto";
import prisma from "../db/prisma.js";
import { newId } from "../utils/ids.js";
import { decryptJson } from "../utils/secrets.js";

// Webhooks: when a payment changes, ImaraPay POSTs a signed event to each of the business's endpoints.
//
//   Imara-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the endpoint's secret>
//
// A 2xx answer within 10 seconds counts as delivered. Anything else is retried after
// 1 min, 5 min, 30 min, 2 h, 6 h and 24 h, then marked failed. server.js runs the retries.

export const EVENT_TYPES = ["transaction.succeeded", "transaction.failed", "transaction.expired", "refund.succeeded"];

const RETRY_MINUTES = [1, 5, 30, 120, 360, 1440];
const TIMEOUT_MS = 10_000;

export const newSecret = () => `whsec_${crypto.randomBytes(24).toString("base64url")}`;

export const sign = (secret, timestamp, body) => crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

// Queues the event for every enabled endpoint that wants it, and sends it straight away.
// Never throws: a webhook problem must not undo the payment change that caused it.
export const emitEvent = async ({ merchantId, mode, type, object }) => {
  try {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: { merchantId, mode, enabled: true, OR: [{ events: { has: "*" } }, { events: { has: type } }] },
    });
    if (!endpoints.length) return;

    const eventId = newId("evt");
    const rows = await Promise.all(
      endpoints.map((e) => prisma.webhookDelivery.create({ data: { id: newId("wd"), endpointId: e.id, eventId, eventType: type, eventData: { object } } })),
    );
    for (const row of rows) deliver(row.id).catch((err) => console.error("webhook delivery failed:", err.message));
  } catch (err) {
    console.error("webhook event not queued:", type, err.message);
  }
};

// Sends one delivery now. Claims it first, so the retry loop and a "send again" click can't send it twice at once.
export const deliver = async (id) => {
  const claimed = await prisma.webhookDelivery.updateMany({
    where: { id, status: "pending", nextAttemptAt: { lte: new Date() } },
    data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + 2 * TIMEOUT_MS) },
  });
  if (!claimed.count) return prisma.webhookDelivery.findUnique({ where: { id } });

  const d = await prisma.webhookDelivery.findUnique({ where: { id }, include: { endpoint: true } });
  const secret = decryptJson(d.endpoint.secretEnc).secret;

  const body = JSON.stringify({ id: d.eventId, object: "event", type: d.eventType, mode: d.endpoint.mode, created_at: d.createdAt, data: d.eventData });
  const timestamp = Math.floor(Date.now() / 1000);
  const startedAt = Date.now();

  let statusCode = null;
  let response = null;
  let error = null;
  try {
    const res = await fetch(d.endpoint.url, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "content-type": "application/json",
        "user-agent": "ImaraPay-Webhooks/1.0",
        "imara-signature": `t=${timestamp},v1=${sign(secret, timestamp, body)}`,
        "imara-event-id": d.eventId,
      },
      body,
    });
    statusCode = res.status;
    response = (await res.text().catch(() => "")).slice(0, 1000) || null;
  } catch (err) {
    error = err.name === "TimeoutError" ? "No answer within 10 seconds" : `Couldn't connect: ${err.cause?.code ?? err.message}`;
  }

  const ok = statusCode !== null && statusCode >= 200 && statusCode < 300;
  const wait = RETRY_MINUTES[d.attempts - 1];
  if (!ok && !error) error = `Your server answered HTTP ${statusCode}`;

  return prisma.webhookDelivery.update({
    where: { id },
    data: {
      status: ok ? "succeeded" : wait ? "pending" : "failed",
      nextAttemptAt: new Date(Date.now() + (wait ?? 0) * 60_000),
      lastStatusCode: statusCode,
      lastResponse: response,
      lastError: ok ? null : error,
      lastDurationMs: Date.now() - startedAt,
      deliveredAt: ok ? new Date() : null,
    },
  });
};

// Sends whatever is due. server.js calls this every 30 seconds.
export const deliverDue = async () => {
  const due = await prisma.webhookDelivery.findMany({ where: { status: "pending", nextAttemptAt: { lte: new Date() } }, orderBy: { nextAttemptAt: "asc" }, take: 25, select: { id: true } });
  await Promise.all(due.map((d) => deliver(d.id).catch((err) => console.error("webhook retry failed:", err.message))));
};

export const toEndpoint = (e, stats = {}) => ({
  id: e.id,
  mode: e.mode,
  url: e.url,
  description: e.description,
  events: e.events,
  enabled: e.enabled,
  created_at: e.createdAt,
  updated_at: e.updatedAt,
  ...stats,
});

export const toDelivery = (d) => ({
  id: d.id,
  status: d.status,
  attempts: d.attempts,
  next_attempt_at: d.nextAttemptAt,
  last_status_code: d.lastStatusCode,
  last_response: d.lastResponse,
  last_error: d.lastError,
  last_duration_ms: d.lastDurationMs,
  delivered_at: d.deliveredAt,
  created_at: d.createdAt,
  event_id: d.eventId,
  event_type: d.eventType,
  event_data: d.eventData,
});
