# Authentication

Every request needs one of your secret API keys. Send it in the `Authorization` header:

```bash
curl {{API_URL}}/v1/transactions \
  -H "Authorization: Bearer sk_test_..."
```

## Test and live keys

| Key starts with | Mode | Money |
| --- | --- | --- |
| `sk_test_` | Test | None. The [sandbox](testing.md) plays the customer. |
| `sk_live_` | Live | Real payments through the operators. |

The key decides the mode. Each transaction, checkout session and webhook has a `mode` of `test` or `live`, and a key only ever sees its own mode.

Live keys only work once ImaraPay has approved your business. Until then a live key gets `403 account_inactive`.

## Making and revoking keys

Go to **Developers › API keys** in the [dashboard]({{DASHBOARD_URL}}). Owners, admins and developers on your team can make keys. Viewers can't.

- The full key is shown **once**, when you make it. ImaraPay only keeps a fingerprint of it, so it can't show you the key again. Store it somewhere safe right away.
- Revoke a key straight away if it might have leaked. A revoked key gets `401 invalid_api_key`. Make a new key, put it in your server, then revoke the old one.

## Keep keys on your server

A secret key can take payments for your business. Never put it in a website's JavaScript, a mobile app or a public repository. Keep it in an environment variable on your server:

```bash
IMARAPAY_SECRET_KEY=sk_live_...
```

## Integration options

ImaraPay turns on the ways your business can take payments:

| Option | Lets you use |
| --- | --- |
| `api` | `POST /v1/payments` |
| `hosted_checkout` | `POST /v1/checkout/sessions` |
| `payment_links` | Payment links made in the dashboard (no API call) |

New businesses get all three. If one is off, those calls get `403 integration_not_enabled`. Contact ImaraPay to turn it on.

## Errors

| Status | `code` | Meaning |
| --- | --- | --- |
| 401 | `missing_api_key` | No key, or not in the form `Bearer sk_…` |
| 401 | `invalid_api_key` | The key is wrong or was revoked |
| 403 | `account_inactive` | Live key, but the business isn't approved for live payments |
| 403 | `account_closed` | The business account is closed |
