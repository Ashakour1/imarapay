# Transactions

A transaction is one payment attempt: from a [payment prompt](payments.md), or from a customer on a [hosted checkout](checkout.md) page.

## Get a transaction

```bash
curl {{API_URL}}/v1/transactions/txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs \
  -H "Authorization: Bearer sk_test_..."
```

Returns the transaction. If it's `pending` and its time is up, it becomes `expired` before the answer is sent, so you always see the latest status.

## List transactions

```bash
curl "{{API_URL}}/v1/transactions?limit=25&status=succeeded" \
  -H "Authorization: Bearer sk_test_..."
```

| Query | Description |
| --- | --- |
| `limit` | 1 to 100, default 25 |
| `status` | Only this status, like `succeeded` |
| `starting_after` | A transaction id: list the ones made before it (the next page) |

The newest come first:

```json
{
  "data": [ { "id": "txn_B40WxjsBIAARbtdhofnUih98", "object": "transaction", "status": "failed" } ],
  "hasMore": true
}
```

When `hasMore` is `true`, ask for the next page with `starting_after` set to the last id in `data`.

## The transaction object

```json
{
  "id": "txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs",
  "object": "transaction",
  "mode": "test",
  "source": "api",
  "integration": "api",
  "amount": 25,
  "currency": "USD",
  "method": "sahal",
  "status": "succeeded",
  "fee": 0.98,
  "net": 24.02,
  "amountRefunded": 0,
  "customer": { "id": "cus_Sq0LDDkAdVaQrUB9yizQ4MaC", "phone": "+252 90 ••• 9876" },
  "card": null,
  "reference": "order_1042",
  "description": "2 bags of coffee",
  "metadata": { "cart": "88" },
  "failure": null,
  "providerReference": "SBXMXKDTQ209082",
  "riskFlags": [],
  "createdAt": "2026-12-12T12:19:32.519Z",
  "succeededAt": "2026-12-12T12:20:15.514Z",
  "expiresAt": "2026-12-12T12:22:32.518Z"
}
```

| Field | Description |
| --- | --- |
| `id` | Starts with `txn_` |
| `mode` | `test` or `live` |
| `source` | Where it started: `api`, `checkout` or `dashboard` |
| `integration` | `api`, `hosted_checkout` or `payment_links` |
| `amount` | What the customer pays, in the normal unit of the currency |
| `fee` | ImaraPay's fee |
| `net` | What you get: `amount` minus `fee` |
| `amountRefunded` | How much has been refunded so far |
| `status` | See below |
| `customer.phone` | The wallet number, with the middle hidden |
| `card` | For card payments: `{ "brand", "last4" }`. Otherwise `null`. |
| `reference`, `description`, `metadata` | What you sent |
| `failure` | When it failed: `{ "code", "message" }`. Otherwise `null`. |
| `providerReference` | The operator's own id for the payment. Quote it if you contact the operator. |
| `riskFlags` | Reasons ImaraPay's checks noticed this payment, if any. They're for your information; they don't stop the payment. |
| `createdAt`, `succeededAt`, `expiresAt` | Times in UTC (ISO 8601) |

### Statuses

| `status` | Meaning |
| --- | --- |
| `pending` | Waiting for the customer to approve |
| `succeeded` | Paid |
| `failed` | Not paid. See `failure`. |
| `expired` | Not approved in time |
| `partially_refunded` | Paid, then part was refunded |
| `refunded` | Paid, then all of it was refunded |

### Failure codes

| `failure.code` | Meaning |
| --- | --- |
| `insufficient_funds` | Not enough money in the wallet |
| `customer_cancelled` | The customer said no |
| `declined` | The operator refused it |
| `expired` | Nobody answered in time |
| `gateway_error` | The operator returned an error |
| `gateway_unavailable` | The operator couldn't be reached |

`failure.message` describes the problem in plain words. Use `failure.code` to decide what to show the customer.
