import express, { Router } from "express";
import { gatewayCallback } from "../controllers/callbacks.controller.js";

// Gateways tell us how payments went: /callbacks/:connector. No sign-in: each connector checks
// the gateway's signature. The body is kept raw (up to 256 KB) for that check.
const router = Router();

router.post("/:connector", express.raw({ type: "*/*", limit: "256kb" }), gatewayCallback);

export default router;
