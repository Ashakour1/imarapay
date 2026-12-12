import prisma from "../db/prisma.js";
import { decryptJson } from "../utils/secrets.js";
import { applyGatewayEvent, GATEWAYS } from "../services/payments.service.js";

// Our saved keys for a gateway: the webhook must be signed with one of their secrets.
const savedAccounts = async (gatewayCode) => {
  const rows = await prisma.providerAccount.findMany({ where: { credentialsEnc: { not: null }, provider: { connector: gatewayCode } } });
  return rows.map((row) => ({ providerCode: row.providerCode, mode: row.mode, credentials: decryptJson(row.credentialsEnc) }));
};

// Callbacks from gateways: POST /callbacks/:connector (e.g. /callbacks/waafipay).
// The body arrives raw, because signatures are checked over the exact bytes sent.
//
// Answers 200 for anything we accepted, including events we'd already handled or can't match,
// so the gateway stops retrying. Answers 4xx only when the request isn't genuine.

export const gatewayCallback = async (req, res, next) => {
  try {
    const connector = Object.hasOwn(GATEWAYS, req.params.connector) ? GATEWAYS[req.params.connector] : null;
    if (!connector?.readWebhook) return res.status(404).json({ error: "Unknown gateway" });

    let ev;
    try {
      ev = connector.readWebhook({ rawBody: req.body, headers: req.headers, accounts: await savedAccounts(connector.code) });
    } catch (err) {
      return res.status(err.status ?? 400).json({ error: err.message });
    }
    if (ev.test) return res.status(200).json({ ok: true });

    // Claim the event first: a retry, or the same event twice at once, is answered without applying again.
    try {
      await prisma.gatewayEvent.create({ data: { connector: connector.code, eventId: ev.eventId, eventType: ev.eventType, outcome: "processing", payload: ev.payload } });
    } catch (err) {
      if (err.code === "P2002") return res.status(200).json({ ok: true, duplicate: true });
      throw err;
    }

    let result;
    try {
      result = await applyGatewayEvent(connector.code, ev);
    } catch (err) {
      // Let the gateway retry: forget the claim so the retry is processed.
      await prisma.gatewayEvent.delete({ where: { connector_eventId: { connector: connector.code, eventId: ev.eventId } } }).catch(() => {});
      throw err;
    }
    await prisma.gatewayEvent.update({
      where: { connector_eventId: { connector: connector.code, eventId: ev.eventId } },
      data: { outcome: result.outcome, transactionId: result.transactionId ?? null },
    });
    res.status(200).json({ ok: true, outcome: result.outcome });
  } catch (err) {
    next(err);
  }
};
