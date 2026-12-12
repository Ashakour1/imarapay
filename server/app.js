// The Express app: middleware and routes. server.js starts it; tests import it.
import "dotenv/config"; // first, so every file below can read .env
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import adminRoutes from "./routes/admin.routes.js";
import panelRoutes from "./routes/panel.routes.js";
import apiRoutes from "./routes/api/payments.routes.js";
import publicRoutes from "./routes/public.routes.js";
import callbackRoutes from "./routes/callbacks.routes.js";
import checkoutRoutes from "./routes/checkout/checkout.routes.js";
import { errorHandler } from "./middlewares/error.js";

// Money is stored as BigInt (cents). JSON can't hold BigInt, so send it as a number:
// safe up to 9 quadrillion cents, far beyond any real amount.
BigInt.prototype.toJSON = function () {
  return Number(this);
};

const app = express();

// The marketing website (contact form). It's a different site from the panel, with no cookies,
// so it gets its own CORS rule. Set WEBSITE_ORIGIN (comma-separated) in production.
const websiteOrigins = (process.env.WEBSITE_ORIGIN || "http://localhost:3000,http://localhost:3001").split(",").map((o) => o.trim());
app.use("/public", cors({ origin: websiteOrigins }), express.json({ limit: "20kb" }), publicRoutes);

// Gateways calling us back (server to server). Before express.json: signatures need the raw body.
app.use("/callbacks", callbackRoutes);

// The panel runs on another port, so the browser needs permission to call us
// and to send the sign-in cookies along (credentials).
app.use(cors({ origin: process.env.PANEL_ORIGIN || "http://localhost:3000", credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/health", (req, res) => res.json({ ok: true }));

// Used by the panel
app.use("/admin", adminRoutes); // admin console (staff)
app.use("/panel", panelRoutes); // merchant dashboard
app.use("/checkout", checkoutRoutes); // the hosted payment page (customers, no sign-in)

// Called by businesses' own servers, with an API key
app.use("/v1", apiRoutes); // the API we give businesses

// No route matched: answer in JSON so the panel can show the message.
app.use((req, res) => {
  res.status(404).json({ message: `Not found: ${req.method} ${req.path}` });
});

// Must be after the routes.
app.use(errorHandler);

export default app;
