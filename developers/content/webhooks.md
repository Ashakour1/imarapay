# Webhooks

ImaraPay sends a `POST` to your server when something happens, like a payment succeeding. That way you don't have to keep asking.

## Add an endpoint

In the [dashboard]({{DASHBOARD_URL}}), go to **Developers › Webhooks** and add the URL on your server that should receive events. Choose the mode (test or live) and the events you want, or all of them.

- **Live** endpoints must be a public `https://` address.
- **Test** endpoints can be any address, so a local tunnel works while you build.
- You can have up to 10 endpoints per mode.

When you add an endpoint you get its **signing secret** (`whsec_...`). Keep it on your server. You can show it again, or replace it with **Roll secret**, on the endpoint's page.

## Events

| Event | When |
| --- | --- |
| `transaction.succeeded` | A payment succeeded |
| `transaction.failed` | A payment failed |
| `transaction.expired` | Nobody approved a payment in time |
| `refund.succeeded` | Money from a payment was sent back to the customer |
| `ping` | You pressed **Send test event** in the dashboard |

## What you receive

```http
POST /webhooks/imarapay HTTP/1.1
Content-Type: application/json
User-Agent: ImaraPay-Webhooks/1.0
Imara-Event-Id: evt_EcqUCPHKCX2BSlsHx1fPP4ra
Imara-Signature: t=1797078015,v1=4f00ca8348a66cc9fa4da244c6b827c6fec4a6c649d6437c60c736a74613cd76
```

```json
{
  "id": "evt_EcqUCPHKCX2BSlsHx1fPP4ra",
  "object": "event",
  "type": "transaction.succeeded",
  "mode": "test",
  "created_at": "2026-12-12T12:20:15.550Z",
  "data": {
    "object": {
      "id": "txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs",
      "object": "transaction",
      "status": "succeeded",
      "amount": 25,
      "currency": "USD",
      "fee": 0.98,
      "net": 24.02,
      "reference": "order_1042",
      "metadata": { "cart": "88" },
      "succeededAt": "2026-12-12T12:20:15.514Z"
    }
  }
}
```

For `transaction.*` events, `data.object` is the whole [transaction](transactions.md#the-transaction-object). The example above is shortened. Amounts are in the normal unit of the currency, the same as the API.

For `refund.succeeded`, `data.object` is the refund, with the payment it belongs to:

```json
{
  "id": "re_3kPq...",
  "object": "refund",
  "transactionId": "txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs",
  "amount": 10,
  "currency": "USD",
  "status": "succeeded",
  "reason": "Customer returned one bag",
  "manual": false,
  "failureMessage": null,
  "createdAt": "2026-12-12T14:02:11.120Z",
  "decidedAt": "2026-12-12T14:02:11.120Z",
  "transaction": { "id": "txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs", "status": "partially_refunded", "amountRefunded": 10 }
}
```

## Check the signature

Anyone can send a request to your URL, so check that each one really comes from ImaraPay before you trust it. The `Imara-Signature` header has two parts:

- `t`: when it was sent, in seconds since 1970 (Unix time)
- `v1`: an HMAC-SHA256, in hex, of `t` + `.` + the raw request body, using your endpoint's signing secret

Work it out yourself and compare. Use the **raw body exactly as it arrived**: parsing and re-encoding the JSON changes it. Also turn away old timestamps, so a copied request can't be replayed later.

### Node.js (Express)

```js
import crypto from "node:crypto";
import express from "express";

const app = express();
const SECRET = process.env.IMARAPAY_WEBHOOK_SECRET; // whsec_...

const verify = (header, rawBody) => {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto.createHmac("sha256", SECRET).update(`${parts.t}.${rawBody}`).digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300; // 5 minutes
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1 ?? "");
  return fresh && a.length === b.length && crypto.timingSafeEqual(a, b);
};

// express.raw keeps the body exactly as it arrived.
app.post("/webhooks/imarapay", express.raw({ type: "application/json" }), (req, res) => {
  if (!verify(req.get("imara-signature") ?? "", req.body.toString("utf8"))) return res.status(400).send("bad signature");

  const event = JSON.parse(req.body.toString("utf8"));
  if (event.type === "transaction.succeeded") {
    // Mark the order event.data.object.reference as paid (once: see "Answer quickly" below).
  }
  res.sendStatus(200);
});
```

### PHP

```php
<?php
$secret = getenv('IMARAPAY_WEBHOOK_SECRET'); // whsec_...
$body = file_get_contents('php://input');    // the raw body
parse_str(str_replace(',', '&', $_SERVER['HTTP_IMARA_SIGNATURE'] ?? ''), $parts);

$expected = hash_hmac('sha256', ($parts['t'] ?? '') . '.' . $body, $secret);
$fresh = abs(time() - (int) ($parts['t'] ?? 0)) < 300; // 5 minutes

if (!$fresh || !hash_equals($expected, $parts['v1'] ?? '')) {
    http_response_code(400);
    exit('bad signature');
}

$event = json_decode($body, true);
if ($event['type'] === 'transaction.succeeded') {
    // Mark the order $event['data']['object']['reference'] as paid (once).
}
http_response_code(200);
```

## Answer quickly, and handle repeats

- Answer with any **2xx** status within **10 seconds**. Do slow work, like sending emails, after you answer.
- ImaraPay doesn't follow redirects. A `301` or `302` counts as a failure.
- The same event can arrive more than once, for example if your answer was lost. Every event has a unique `id`, also sent in the `Imara-Event-Id` header. Save the ids you've handled and skip repeats.
- Events can arrive out of order. When the order matters, check `status` on the object, or get the latest with [`GET /v1/transactions/:id`](transactions.md#get-a-transaction).

## Retries

If your server doesn't answer with a 2xx in time, ImaraPay tries again after **1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours and 24 hours**. After that the delivery is marked failed.

Every delivery shows on the endpoint's page in the dashboard, with your server's status code, the time it took and any error. You can send any of them again from there.
