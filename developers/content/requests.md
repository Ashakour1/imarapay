# Amounts, retries and limits

Rules that apply to every request.

## Amounts

Send and receive amounts in the **normal unit** of the currency, as a JSON number:

| You send | Means |
| --- | --- |
| `25` | $25.00 |
| `0.10` | 10 cents |
| `1250.50` | KES 1,250.50 |

Don't send more decimal places than the currency has. `0.105` USD gets a validation error.

| Currency | Decimal places |
| --- | --- |
| `USD`, `KES`, `TZS`, `ETB`, `SOS` | 2 |
| `UGX`, `RWF` | 0 |

Answers and webhooks use the same format: `amount`, `fee`, `net` and `amountRefunded`.

## Safe retries (Idempotency-Key)

Networks fail. If you don't get an answer to `POST /v1/payments`, you can't know whether the customer was sent a prompt. To retry safely, send an `Idempotency-Key` header with a value that's unique to the order, such as your order id:

```bash
curl {{API_URL}}/v1/payments \
  -H "Authorization: Bearer sk_test_..." \
  -H "Idempotency-Key: order_1042" \
  ...
```

| You send | You get |
| --- | --- |
| The same key and the same body again | The first answer again, with the header `Idempotent-Replayed: true`. Nothing new is made. |
| The same key with a different body | `409 idempotency_key_reused` |
| The same key while the first request is still running | `409 idempotency_in_progress`. Wait a moment and try again. |

Keys work on `POST /v1/payments` and `POST /v1/checkout/sessions`. They're kept for 24 hours and can be up to 200 characters. Use a new key when you really do want a new payment, such as when the customer tries again after a failure, for example `order_1042-try-2`.

## Rate limits

| What | Limit |
| --- | --- |
| `POST /v1/payments` and `POST /v1/checkout/sessions` | 300 a minute per API key |
| Prompts to the same phone number | 10 in 15 minutes per API key |

Over a limit you get `429 rate_limited`. Wait and try again.

## Pagination

Lists such as `GET /v1/transactions` come back newest first, as `{ "data": [...], "hasMore": true }`. Use `limit` (1–100, default 25) and `starting_after` with the last id you got to read the next page. See [List transactions](transactions.md#list-transactions).

## Ids

Every object has an id with a prefix saying what it is:

| Prefix | Object |
| --- | --- |
| `txn_` | Transaction |
| `cs_` | Checkout session |
| `cus_` | Customer |
| `re_` | Refund |
| `evt_` | Webhook event |

## Times

Times are in UTC, in ISO 8601 form: `2026-12-12T12:19:32.519Z`.
