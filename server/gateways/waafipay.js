import crypto from "node:crypto";
import { toMajor, toMinor } from "../utils/money.js";

// WaafiPay: EVC Plus, ZAAD, Sahal. Docs: https://docs.waafipay.com
// Keys are saved in admin → Gateways → Credentials (test and live), not in this file.

const apis = {
    production: {
        baseUrl: () => process.env.WAAFIPAY_URL || "https://api.waafipay.net/asm",
    },
    sandbox: {
        baseUrl: () => process.env.WAAFIPAY_SANDBOX_URL || "https://sandbox.waafipay.com/asm",
    },
};

// How long we wait for the customer's PIN. After that the payment stays pending and the webhook finishes it.
const TIMEOUT_MS = () => Number(process.env.WAAFIPAY_TIMEOUT_MS) || 60000;

// WaafiPay's error message → our failure code.
const failure = (message) => {
    const text = String(message ?? "");
    if (/E10205|INSUFFICIENT|BALANCE|kuguma filna/i.test(text)) return { failureCode: "insufficient_funds", failureMessage: "The customer doesn't have enough money." };
    if (/CANCEL|REJECT/i.test(text)) return { failureCode: "customer_cancelled", failureMessage: "The customer cancelled the payment." };
    if (/INVALID_API|AUTH/i.test(text)) return { failureCode: "gateway_unavailable", failureMessage: "The payment couldn't be processed right now. Try again later." };
    return { failureCode: "declined", failureMessage: `The payment was declined (${text}).` };
};

/**
 * Sends the payment prompt to the customer's phone (API_PURCHASE).
 * Returns { status: "succeeded" | "failed" | "pending", providerRef, request, response }.
 */
async function startPayment({ txn, phone, credentials, env, description }) {
    const requestData = {
        schemaVersion: "1.0",
        requestId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        channelName: "WEB",
        serviceName: "API_PURCHASE",
        serviceParams: {
            merchantUid: credentials.merchant_uid,
            apiUserId: credentials.api_user_id,
            apiKey: credentials.api_key,
            paymentMethod: "MWALLET_ACCOUNT",
            payerInfo: {
                accountNo: String(phone).replace("+", ""), // 252611111111
            },
            transactionInfo: {
                referenceId: txn.id, // comes back in the webhook, so we know which payment it is
                invoiceId: txn.id,
                amount: toMajor(txn.amount, txn.currency), // 2500 cents → "25.00"
                currency: txn.currency,
                description: description || `Payment ${txn.id}`,
            },
        },
    };

    // What we save in the payment's history: no API key, phone masked.
    const accountNo = requestData.serviceParams.payerInfo.accountNo;
    const request = {
        ...requestData,
        serviceParams: { ...requestData.serviceParams, apiKey: "••••", payerInfo: { accountNo: `${accountNo.slice(0, 5)}•••${accountNo.slice(-4)}` } },
    };

    let data;
    try {
        const response = await fetch(apis[env].baseUrl(), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            body: JSON.stringify(requestData),
            signal: AbortSignal.timeout(TIMEOUT_MS()),
        });
        data = await response.json();
    } catch (err) {
        // No answer in time: the customer may still approve, so wait for the webhook.
        if (err.name === "TimeoutError") return { status: "pending", request, response: { error: "timeout" } };
        // Couldn't reach WaafiPay at all.
        return { status: "failed", failureCode: "gateway_unavailable", failureMessage: "The payment couldn't be processed right now. Try again later.", request, response: { error: err.message } };
    }

    const providerRef = data.params?.transactionId ? String(data.params.transactionId) : undefined;

    if (data.responseCode === "2001" && data.params?.state === "APPROVED") {
        return { status: "succeeded", providerRef, request, response: data };
    }
    if (data.responseCode === "2001") {
        return { status: "pending", providerRef, request, response: data }; // accepted, not finished yet
    }
    return { status: "failed", ...failure(`${data.errorCode} ${data.responseMsg}`), providerRef, request, response: data };
}

/**
 * Checks a webhook from WaafiPay and returns it in our words.
 * WaafiPay signs it: X-Webhook-Signature = HMAC-SHA256("{timestamp}.{eventId}.{body}", webhook secret).
 * `accounts` are our saved WaafiPay keys; one of them must have the right webhook secret.
 */
function readWebhook({ rawBody, headers, accounts }) {
    const raw = String(rawBody ?? "");
    const signature = String(headers["x-webhook-signature"] ?? "");
    const timestamp = Number(headers["x-webhook-timestamp"]);
    const eventId = String(headers["x-webhook-event-id"] ?? "");
    const error = (status, message) => Object.assign(new Error(message), { status });

    let body;
    try {
        body = JSON.parse(raw);
    } catch {
        throw error(400, "Body isn't JSON");
    }

    // WaafiPay's "is your URL working?" ping isn't signed.
    if (!signature && body.event === "webhook.test") return { test: true };

    if (!signature || !eventId) throw error(401, "Missing signature");
    if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300) throw error(401, "Timestamp too old");

    const signed = `${timestamp}.${eventId}.${raw}`;
    const signedBy = accounts.find((a) => {
        if (!a.credentials?.webhook_secret) return false;
        const expected = crypto.createHmac("sha256", a.credentials.webhook_secret).update(signed).digest("hex");
        return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
    });
    if (!signedBy) throw error(401, "Bad signature");
    const account = { mode: signedBy.mode, providerCode: signedBy.providerCode };

    const payment = body.payment ?? {};
    const approved = body.event === "authorization" && payment.status === "APPROVED";
    const declined = body.event === "declined";

    // Refunds, voids…: we only record them for now.
    if (!approved && !declined) return { eventId, kind: "other", eventType: body.event, account, payload: body };

    return {
        eventId,
        kind: "payment",
        eventType: body.event,
        account, // which of our keys signed it: must match the payment's mode and method
        paymentId: String(payment.reference_id), // our transaction id
        status: approved ? "succeeded" : "failed",
        amount: toMinor(payment.amount, payment.currency), // "25.00" → 2500 cents
        currency: payment.currency,
        providerRef: payment.transaction_id && payment.transaction_id !== "0" ? String(payment.transaction_id) : null,
        failure: declined ? failure(payment.status) : null,
        payload: body,
    };
}

export default {
    code: "waafipay",
    name: "WaafiPay",
    docs: "https://docs.waafipay.com",
    // What admin → Gateways → Credentials asks for.
    credentialFields: [
        { key: "merchant_uid", label: "Merchant UID", hint: "From WaafiPay, e.g. M0910291" },
        { key: "api_user_id", label: "API user ID" },
        { key: "api_key", label: "API key", secret: true },
        { key: "webhook_secret", label: "Webhook secret", secret: true, optional: true, hint: "Without it, WaafiPay webhooks are refused." },
    ],
    startPayment,
    readWebhook,
};
