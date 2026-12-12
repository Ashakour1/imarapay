# ImaraPay API

Take mobile money payments in East Africa from your own server. You make one integration and ImaraPay connects you to each operator.

There are two ways to take a payment:

| | What happens | Use it when |
| --- | --- | --- |
| [Payment prompts](payments.md) | Your server sends `POST /v1/payments` with the customer's phone. The customer gets a prompt on their phone and enters their PIN. | You already ask for the phone number in your own app or till. |
| [Hosted checkout](checkout.md) | Your server makes a checkout session and sends the customer to its `url`. ImaraPay's page asks how they want to pay. | You want a ready-made payment page and don't want to build a form. |

Either way, you get told how it went by a [webhook](webhooks.md), or you can ask with [`GET /v1/transactions/:id`](transactions.md).

## Quickstart

**1. Get a test key.** [Create an account]({{DASHBOARD_URL}}/register), then go to **Developers › API keys** in the dashboard and make a **test** key. It starts with `sk_test_`.

**2. Send a payment prompt.** Test keys never move real money: the [sandbox](testing.md) plays the customer.

```bash
curl {{API_URL}}/v1/payments \
  -H "Authorization: Bearer sk_test_..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order_1042" \
  -d '{
    "amount": 25,
    "currency": "USD",
    "method": "sahal",
    "phone": "+252 90 444 9876",
    "reference": "order_1042"
  }'
```

The answer is the new transaction. It is `pending` while the customer has the prompt on their phone:

```json
{
  "id": "txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs",
  "object": "transaction",
  "status": "pending",
  "amount": 25,
  "currency": "USD",
  "method": "sahal",
  "fee": 0.98,
  "net": 24.02,
  "reference": "order_1042",
  "expiresAt": "2026-12-12T12:22:32.518Z"
}
```

**3. Find out how it went.** After a few seconds the sandbox answers and the payment becomes `succeeded`. Ask for it:

```bash
curl {{API_URL}}/v1/transactions/txn_XpFQSZgdgkI6SHJOjJ7Ur0Vs \
  -H "Authorization: Bearer sk_test_..."
```

Or add a [webhook](webhooks.md) endpoint, and ImaraPay sends `transaction.succeeded` to your server as soon as it happens.

**4. Go live.** Send your business documents for review in the dashboard. Once ImaraPay approves your business, make a **live** key (`sk_live_`) and use it in place of the test key. Nothing else changes.

## The basics

- **Base URL:** `{{API_URL}}/v1`
- **Format:** send JSON with `Content-Type: application/json`. Every answer is JSON.
- **Amounts** are in the normal unit of the currency: `25` is $25.00 and `0.10` is 10 cents. See [Amounts, retries and limits](requests.md).
- **Test and live** use the same URLs. Your key decides which: a test key only sees test payments, and a live key only sees live ones.

## What the API can do today

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/v1/payments` | Send a payment prompt to a customer's phone |
| `GET` | `/v1/transactions` | List your payments, newest first |
| `GET` | `/v1/transactions/:id` | Get one payment |
| `POST` | `/v1/checkout/sessions` | Make a hosted payment page |
| `GET` | `/v1/checkout/sessions/:id` | Get a checkout session and its payment |

Refunds, balance and a list of payment methods are not in the API yet. For now refunds are made by ImaraPay staff. Contact support with the transaction id.
