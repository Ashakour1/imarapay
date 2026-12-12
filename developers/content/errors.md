# Errors

Any status of 400 or more is an error. Errors come in two shapes.

**Most errors** have a short `code` your code can check, and a `message` for people:

```json
{
  "message": "This payment method isn't available for USD right now.",
  "code": "method_unavailable"
}
```

**Validation errors** (`400`) list each field that's wrong. A field inside an object is named with its path, like `customer.email`:

```json
{
  "error": "Invalid input",
  "fields": {
    "amount": ["Send amount as a number, e.g. 0.10 for 10 cents or 25 for $25.00"],
    "currency": ["Unsupported currency"],
    "phone": ["Send the customer's phone number"]
  }
}
```

Check for `code` first, then for `fields`. Messages may be reworded over time, so don't match on their text.

## Codes

| Status | `code` | Meaning | What to do |
| --- | --- | --- | --- |
| 400 | `invalid_phone` | The phone number can't be read | Send it with the country code |
| 400 | `method_unavailable` | That method isn't open for this currency now | Offer another method |
| 400 | `limit_exceeded` | Over a limit for your business | Contact ImaraPay to raise it |
| 400 | `amount_too_small` | The fees would be more than the payment | Charge more |
| 401 | `missing_api_key` | No key sent | Send `Authorization: Bearer sk_…` |
| 401 | `invalid_api_key` | Wrong or revoked key | Check the key, or make a new one |
| 403 | `account_inactive` | Live key, but the business isn't approved yet | Finish verification in the dashboard |
| 403 | `account_closed` | The business account is closed | Contact ImaraPay |
| 403 | `integration_not_enabled` | That way of taking payments isn't on for you | Contact ImaraPay |
| 403 | `blocked` | ImaraPay won't take payments from this customer | Don't retry |
| 404 | `not_found` | No such object for this key's mode | Check the id, and test vs live |
| 409 | `idempotency_key_reused` | The `Idempotency-Key` was used with a different body | Use a new key |
| 409 | `idempotency_in_progress` | The first request with this key is still running | Retry in a moment |
| 429 | `rate_limited` | Too many requests | Wait, then retry |
| 500 | | Something went wrong at ImaraPay | Retry with the same `Idempotency-Key` |
| 503 | `provider_not_connected` | Live payments through this method aren't connected yet | Offer another method |

A failed **payment** isn't an error: the request worked, and the transaction has `status: "failed"` with a [failure code](transactions.md#failure-codes).
