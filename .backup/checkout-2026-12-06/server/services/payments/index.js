// The payment engine. Checkout pages, payment links, the API and the dashboard all come through here.
//
//   checks.js     is this payment allowed? (business, method, amount, limits)
//   customers.js  find or add the paying customer
//   start.js      check → save as pending → send to the gateway
//   finish.js     how a pending payment ends (gateway answer, status check, webhook, expiry)
//   checkout.js   hosted checkout pages
//   format.js     what the API returns
//
// Talking to WaafiPay, Stripe… lives in gateways/, never here.

export { PaymentError } from "./errors.js";
export { availableMethods } from "./checks.js";
export { startPayment } from "./start.js";
export { finishTransaction, settleTransaction, settlePending, applyGatewayEvent } from "./finish.js";
export { createCheckoutSession, refreshSession, payCheckoutSession } from "./checkout.js";
export { checkoutUrl, toTransaction, toSession } from "./format.js";
