import prisma from "../../db/prisma.js";
import { newId } from "../../utils/ids.js";
import { hashPhone, maskPhone, normalizePhone } from "../../utils/phone.js";
import { encryptJson } from "../../utils/secrets.js";
import { quote } from "../pricing.service.js";
import { riskFlagsFor } from "../risk.service.js";
import { checkPayment } from "./checks.js";
import { findOrAddCustomer } from "./customers.js";
import { PaymentError } from "./errors.js";
import { finishTransaction, toChange } from "./finish.js";

const PROMPT_LIFETIME_MS = 3 * 60 * 1000; // the customer has 3 minutes to approve on their phone

/**
 * Starts a payment, in three steps:
 *   1. check it (business, method, amount, limits)
 *   2. save it as pending, with its fee
 *   3. send it to the gateway, which prompts the customer's phone
 */

export async function startPayment({ merchant, mode, method, amount, currency, phone: rawPhone, source, apiKeyId = null, checkoutSessionId = null, reference = null, description = null, metadata = {}, customer: who = {} }) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new PaymentError(400, "invalid_phone", "Enter the phone number with the country code, like +252 61 234 5678.");

  // 1. Check
  const { provider, connection } = await checkPayment({ merchant, mode, method, amount, currency });

  // 2. Save
  const money = await quote({ merchantId: merchant.id, method, currency, amount });
  const customer = await findOrAddCustomer({ merchantId: merchant.id, mode, phone, name: who.name, email: who.email });
  const phoneHash = hashPhone(merchant.id, phone);
  const riskFlags = await riskFlagsFor({ merchantId: merchant.id, mode, currency, amount, phoneHash });

  const txn = await prisma.transaction.create({
    data: {
      id: newId("txn"),
      merchantId: merchant.id,
      mode,
      source,
      apiKeyId,
      checkoutSessionId,
      customerId: customer.id,
      amount,
      currency,
      method,
      status: "pending",
      feeAmount: money.fee,
      providerCost: money.providerCost,
      netAmount: money.net,
      customerPhone: maskPhone(phone),
      customerPhoneEnc: encryptJson({ phone }),
      customerPhoneHash: phoneHash,
      riskFlags,
      reference,
      description,
      metadata,
      connector: connection.connector.code,
      expiresAt: new Date(Date.now() + PROMPT_LIFETIME_MS),
    },
  });

  // 3. Send. The sandbox answers at once, so we wait for it. A real gateway can hold the request
  // until the customer types their PIN, so it runs in the background and the caller checks back.
  const sending = sendToGateway({ txn, provider, connection, phone, description });
  if (connection.connector.testOnly) {
    await sending;
    return prisma.transaction.findUnique({ where: { id: txn.id } });
  }
  sending.catch((err) => console.error(`payment ${txn.id}: sending to ${connection.connector.code} failed:`, err));
  return txn;
}

/** Calls the gateway, logs the call, and records its answer if it already has one. */
async function sendToGateway({ txn, provider, connection, phone, description }) {
  const started = Date.now();
  let result;
  try {
    result = await connection.connector.startPayment({ txn, phone, credentials: connection.credentials, env: connection.env, description });
  } catch (err) {
    // A bug or bad configuration on our side, before anything reached the gateway.
    result = { status: "failed", failureCode: "gateway_error", failureMessage: "The payment couldn't be processed right now. Try again later.", response: { error: err.message } };
  }

  // Record the answer first, then the log line: once the line exists, the payment is up to date.
  if (result.providerRef) await prisma.transaction.updateMany({ where: { id: txn.id, providerRef: null }, data: { providerRef: result.providerRef } });
  if (result.status !== "pending") await finishTransaction(txn, toChange(result));

  await prisma.transactionAttempt.create({
    data: {
      transactionId: txn.id,
      provider: provider.code,
      action: "initiate",
      request: result.request ?? { amount: Number(txn.amount), currency: txn.currency, phone: txn.customerPhone },
      response: result.response ?? {},
      outcome: result.status === "pending" ? "sent" : result.status,
      durationMs: Date.now() - started,
    },
  });
}
