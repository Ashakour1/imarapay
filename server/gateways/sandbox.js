// The sandbox: fake payments for TEST mode when a gateway has no test keys saved. No money moves.
// The last four digits of the customer's phone (or card, for card payments) choose the result:
//
//   …0001  fails: not enough money
//   …0002  fails: the customer cancelled
//   …0003  no answer: stays pending until it expires
//   anything else  succeeds
//
// Test cards (they pass the card-number check): 4242 4242 4242 4242 succeeds,
// 4000 0000 0001 0001 not enough money, 4000 0000 0000 0002 cancelled/declined.
//
// The customer "answers" a few seconds after the prompt, like on a real phone.

const DELAY_MS = 4000;

const CASES = {
  "0001": { status: "failed", failureCode: "insufficient_funds", failureMessage: "The customer doesn't have enough money." },
  "0002": { status: "failed", failureCode: "customer_cancelled", failureMessage: "The customer cancelled the payment." },
  "0003": null, // never answers
};

const reference = () => `SBX${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e4)}`;

async function startPayment() {
  return { status: "pending", providerRef: reference(), request: { sandbox: true }, response: { sandbox: true, message: "Payment prompt sent (simulated)." } };
}

async function checkStatus({ txn }) {
  if (Date.now() < txn.createdAt.getTime() + DELAY_MS) return null; // still "waiting for the PIN"
  const lastFour = txn.cardLast4 ?? String(txn.customerPhone ?? "").slice(-4); // masked numbers keep the last 4 digits
  if (lastFour in CASES) return CASES[lastFour];
  return { status: "succeeded" };
}

async function refund() {
  return { status: "succeeded", providerRef: reference() };
}

export default {
  code: "sandbox",
  name: "Sandbox (simulated)",
  testOnly: true,
  credentialFields: [],
  startPayment,
  checkStatus,
  refund,
};
