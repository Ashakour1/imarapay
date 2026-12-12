import { Router } from "express";
import { submitContact } from "../controllers/contact.controller.js";
import { perIpLimiter } from "../middlewares/rateLimit.js";

// Open to the marketing website, no sign-in: /public/*
const router = Router();

// At most 5 messages per IP an hour, so the form can't be used to flood the inbox.
router.post("/contact", perIpLimiter({ max: 5, windowMs: 60 * 60 * 1000 }), submitContact);

export default router;
