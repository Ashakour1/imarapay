import app from "./app.js";
import { deliverDue } from "./services/webhooks.service.js";
import { settlePending } from "./services/payments.service.js";

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

// Webhook retries: every 30 seconds, send the deliveries that are due.
setInterval(() => deliverDue().catch((err) => console.error("webhook retries failed:", err.message)), 30_000);

// Finish pending payments nobody is looking at: sandbox answers, and payments past their expiry.
// Without this they'd only move (and send their webhook) when someone read them.
setInterval(() => settlePending({ OR: [{ mode: "test" }, { expiresAt: { lte: new Date() } }] }).catch((err) => console.error("settling payments failed:", err.message)), 15_000);
