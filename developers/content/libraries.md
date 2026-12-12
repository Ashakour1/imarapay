# Libraries and plugins

The API is plain HTTPS and JSON, so any language that can make a web request can use it. The examples on these pages use `curl`, Node.js and PHP.

## Coming next

| | Status |
| --- | --- |
| Node.js library | In progress |
| PHP library | In progress |
| WooCommerce plugin | After the PHP library |
| Shopify | Needs Shopify to approve ImaraPay as a payments partner first. Until then, Shopify shops can send customers a [hosted checkout](checkout.md) link. |

These pages will be updated as each one is released.

## Without a library

A payment prompt in Node.js, with nothing to install:

```js
const res = await fetch("{{API_URL}}/v1/payments", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.IMARAPAY_SECRET_KEY}`,
    "Content-Type": "application/json",
    "Idempotency-Key": "order_1042",
  },
  body: JSON.stringify({ amount: 25, currency: "USD", method: "evc_plus", phone: "+252 61 234 5678", reference: "order_1042" }),
});
const transaction = await res.json();
if (!res.ok) throw new Error(transaction.message ?? "Invalid input");
console.log(transaction.id, transaction.status);
```

And in PHP:

```php
<?php
$ch = curl_init('{{API_URL}}/v1/payments');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . getenv('IMARAPAY_SECRET_KEY'),
        'Content-Type: application/json',
        'Idempotency-Key: order_1042',
    ],
    CURLOPT_POSTFIELDS => json_encode([
        'amount' => 25,
        'currency' => 'USD',
        'method' => 'evc_plus',
        'phone' => '+252 61 234 5678',
        'reference' => 'order_1042',
    ]),
]);
$transaction = json_decode(curl_exec($ch), true);
echo $transaction['id'] . ' ' . $transaction['status'];
```
