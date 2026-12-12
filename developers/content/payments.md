# Payment prompts

`POST /v1/payments` asks a customer to pay from their mobile money wallet. They get a prompt on their phone and approve it with their PIN.

Needs the `api` [integration option](authentication.md#integration-options).

## Send a prompt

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
    "reference": "order_1042",
    "description": "2 bags of coffee",
    "metadata": { "cart": "88" },
    "customer": { "name": "Ayaan Warsame", "email": "ayaan@example.com" }
  }'
```

### Body

| Field | Type | | Description |
| --- | --- | --- | --- |
| `amount` | number | required | In the normal unit of the currency: `25` is $25.00, `0.10` is 10 cents. See [amounts](requests.md#amounts). |
| `currency` | string | required | `USD`, `KES`, `UGX`, `TZS`, `RWF`, `ETB` or `SOS`. The method must accept it. |
| `method` | string | required | The wallet to charge, such as `evc_plus`, `zaad`, `sahal` or `mpesa`. See [methods](testing.md#which-methods-you-can-test). |
| `phone` | string | required | The customer's wallet number, with the country code, like `+252 61 234 5678`. Spaces are fine. |
| `reference` | string | | Your own id for this order, up to 100 characters. Shown in the dashboard and sent back in webhooks. |
| `description` | string | | What the payment is for, up to 200 characters. |
| `metadata` | object | | Up to 20 keys of your own data. Keys up to 40 characters; values are strings (up to 500), numbers or true/false. |
| `customer.name` | string | | The customer's name. |
| `customer.email` | string | | If given, ImaraPay emails the customer a receipt when the payment succeeds. |

Send an `Idempotency-Key` header so a retry after a network error can't charge the customer twice. See [retries](requests.md#safe-retries-idempotency-key).

### Answer

`201 Created`, with the [transaction](transactions.md#the-transaction-object):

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
  "status": "pending",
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
  "succeededAt": null,
  "expiresAt": "2026-12-12T12:22:32.518Z"
}
```

## What happens next

The customer has **3 minutes** to approve the prompt (`expiresAt`).

| `status` | Meaning | What to do |
| --- | --- | --- |
| `pending` | The prompt is on the customer's phone | Wait for the webhook, or check again |
| `succeeded` | The customer paid | Give them what they bought |
| `failed` | They declined, didn't have enough money, or the operator refused | Show `failure.message` and let them try again |
| `expired` | Nobody answered in 3 minutes | Let them try again |

Some operators wait for the customer's PIN before they answer, so in live mode the answer to `POST /v1/payments` can already be `succeeded` or `failed`. Always check `status`. Don't assume `pending`.

To hear about the result:

- **Webhooks (best):** add an endpoint and listen for `transaction.succeeded`, `transaction.failed` and `transaction.expired`. See [Webhooks](webhooks.md).
- **Checking:** call [`GET /v1/transactions/:id`](transactions.md#get-a-transaction) every few seconds until the status isn't `pending`.

Only give the customer what they bought once you see `succeeded` from ImaraPay, either by webhook or by `GET`. A message from the customer's browser or app isn't proof of payment.

## Limits

- 300 payment requests a minute per API key.
- 10 prompts to the same phone number in 15 minutes per API key, so nobody can flood a customer with prompts.
- Your business may have limits per payment, per day and per month. Payments over them get `400 limit_exceeded`.

Over a rate limit you get `429 rate_limited`.

## Errors

| Status | `code` | Meaning |
| --- | --- | --- |
| 400 | *(validation)* | A field is missing or wrong. See `fields` in the answer. |
| 400 | `invalid_phone` | The phone number can't be read. Send it with the country code. |
| 400 | `method_unavailable` | That method isn't open for this currency right now |
| 400 | `limit_exceeded` | Over one of your business's limits |
| 400 | `amount_too_small` | The fees would be more than the payment |
| 403 | `integration_not_enabled` | The `api` option isn't on for your business |
| 403 | `blocked` | ImaraPay doesn't accept payments from this customer |
| 429 | `rate_limited` | Too many requests. Wait and try again. |
| 503 | `provider_not_connected` | Live payments through this method aren't connected yet |

The full list is on the [Errors](errors.md) page.
