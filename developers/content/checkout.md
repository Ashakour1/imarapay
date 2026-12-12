# Hosted checkout

A checkout session is a payment page hosted by ImaraPay. Your server makes the session and sends the customer to its `url`. The customer picks a method, enters their details and pays. Then a button takes them back to your site.

Needs the `hosted_checkout` [integration option](authentication.md#integration-options).

## Make a session

```bash
curl {{API_URL}}/v1/checkout/sessions \
  -H "Authorization: Bearer sk_test_..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order_1043" \
  -d '{
    "amount": 30,
    "currency": "USD",
    "description": "Order 1043",
    "reference": "order_1043",
    "product": { "name": "Coffee beans 1 kg", "quantity": 2 },
    "terms": "Non-refundable",
    "successUrl": "https://shop.example.com/orders/1043/thanks",
    "cancelUrl": "https://shop.example.com/cart",
    "metadata": { "cart": "89" }
  }'
```

### Body

| Field | Type | | Description |
| --- | --- | --- | --- |
| `amount` | number | required | The **total** to pay, in the normal unit of the currency |
| `currency` | string | required | `USD`, `KES`, `UGX`, `TZS`, `RWF`, `ETB` or `SOS` |
| `description` | string | | Shown on the page, up to 200 characters |
| `reference` | string | | Your own id for the order, up to 100 characters. Copied onto the payment. |
| `product.name` | string | | What's being bought, up to 120 characters |
| `product.description` | string | | Up to 500 characters |
| `product.image` | string | | A public `https://` image URL |
| `product.quantity` | integer | | 1 to 999, default 1. `amount` must divide evenly by it. |
| `terms` | string | | Your terms in a few words, like "Non-refundable", up to 1000 characters. The customer must tick "I agree" before paying, and the terms print on the receipt. |
| `termsUrl` | string | | A link to your full terms. Also makes the customer tick "I agree". |
| `methods` | string[] | | Only offer these methods, like `["evc_plus", "zaad"]`. Leave it out to offer every method open for the currency. |
| `successUrl` | string | | Where the **Return to your shop** button goes after paying |
| `cancelUrl` | string | | Where the back arrow goes before paying |
| `metadata` | object | | Your own data, as for [payments](payments.md#body). Copied onto the payment. |

### Answer

`201 Created`:

```json
{
  "id": "cs_JQZI1cDGvpSi7v3U6UVFP2rA",
  "object": "checkout_session",
  "mode": "test",
  "url": "{{DASHBOARD_URL}}/c/cs_JQZI1cDGvpSi7v3U6UVFP2rA",
  "status": "open",
  "amount": 30,
  "currency": "USD",
  "description": "Order 1043",
  "product": { "name": "Coffee beans 1 kg", "quantity": 2 },
  "terms": "Non-refundable",
  "termsUrl": null,
  "reference": "order_1043",
  "methods": [],
  "successUrl": "https://shop.example.com/orders/1043/thanks",
  "cancelUrl": "https://shop.example.com/cart",
  "metadata": { "cart": "89" },
  "billing": null,
  "expiresAt": "2026-12-13T12:19:11.719Z",
  "paidAt": null,
  "createdAt": "2026-12-12T12:19:11.719Z",
  "payment": null
}
```

Send the customer to `url`. The page stays open until `expiresAt`, 24 hours by default.

## Statuses

| `status` | Meaning |
| --- | --- |
| `open` | Waiting for the customer. They can try more than once, for example after a failed payment. |
| `paid` | A payment succeeded. `paidAt` and `payment` are set. |
| `expired` | Nobody paid before `expiresAt` |

## After the customer pays

The page shows the payment as done, with a receipt the customer can download. If you sent `successUrl`, a button takes them there. The button doesn't add anything to the URL, so put your own order id in it, like `/orders/1043/thanks`.

**Don't treat reaching `successUrl` as proof of payment.** Anyone can open that address. Confirm with ImaraPay, in one of two ways:

- **Webhook:** `transaction.succeeded` arrives with the session's `reference` and `metadata` copied onto the payment.
- **Get the session:** `GET /v1/checkout/sessions/:id` and check `status` is `paid`.

## Get a session

```bash
curl {{API_URL}}/v1/checkout/sessions/cs_JQZI1cDGvpSi7v3U6UVFP2rA \
  -H "Authorization: Bearer sk_test_..."
```

Returns the session as above. Once someone has paid, `payment` holds the successful [transaction](transactions.md#the-transaction-object). `billing` holds the details the customer typed: `name`, `email`, `address`, `city`, `country`, and when they agreed to your terms (`termsAcceptedAt`). Their phone number is on the payment.

## Errors

| Status | `code` | Meaning |
| --- | --- | --- |
| 400 | *(validation)* | A field is missing or wrong. See `fields`. |
| 400 | `method_unavailable` | A method in `methods` isn't open for this currency, or no method is |
| 403 | `integration_not_enabled` | The `hosted_checkout` option isn't on for your business |
| 404 | `not_found` | No session with that id for this key's mode |
