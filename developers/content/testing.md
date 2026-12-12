# Testing

With a test key (`sk_test_`) no real money moves. Unless ImaraPay has connected a real test account for a method, the **sandbox** plays the customer and answers a few seconds after the prompt.

## Test phone numbers

The **last four digits** of the phone number decide what the customer "does":

| Phone ends in | Result | `failure.code` |
| --- | --- | --- |
| `0001` | Fails: not enough money | `insufficient_funds` |
| `0002` | Fails: the customer cancelled | `customer_cancelled` |
| `0003` | No answer. The payment stays `pending`, then becomes `expired` after 3 minutes | `expired` |
| anything else | Succeeds | |

For example, `+252 90 444 9876` succeeds and `+252 90 000 0001` fails.

## Test cards

On the [hosted checkout](checkout.md) page, where card payments are switched on:

| Card number | Result |
| --- | --- |
| `4242 4242 4242 4242` | Succeeds |
| `4000 0000 0001 0001` | Fails: not enough money |
| `4000 0000 0000 0002` | Fails: the customer cancelled |

Use any expiry date in the future and any 3-digit CVC.

## How a test payment moves

1. `POST /v1/payments` answers straight away with `status: "pending"`.
2. About 4 seconds later the sandbox answers.
3. Within about 15 seconds the payment moves to `succeeded` or `failed`, and your [webhooks](webhooks.md) are sent. Reading it with `GET /v1/transactions/:id` also updates it straight away.

## Which methods you can test

ImaraPay chooses which payment methods are open in test mode. If a method isn't open for that currency, you get `400 method_unavailable`. The method codes are:

| Code | Name | Currency |
| --- | --- | --- |
| `evc_plus` | EVC Plus | USD |
| `zaad` | ZAAD | USD |
| `sahal` | Sahal | USD |
| `mpesa` | M-Pesa | KES |
| `card` | Visa and Mastercard | USD |

## Testing webhooks

Add a **test** endpoint in **Developers › Webhooks**. A test endpoint may use `http://`, so a local tunnel works. Then:

- press **Send test event** to get a `ping` at your endpoint, or
- make a test payment and wait for `transaction.succeeded`.

Each delivery, with your server's answer, shows on the endpoint's page, where you can send it again.
