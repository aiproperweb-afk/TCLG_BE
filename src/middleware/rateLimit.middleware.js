import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { MESSAGES } from "../constants/messages.js";

const handler = (message) => (_req, res, _next, options) =>
  res.status(options.statusCode).json({ success: false, message });

/** General API limiter: 300 requests / 15 min per IP. */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: handler(MESSAGES.TOO_MANY_REQUESTS),
});

/** Login limiter: 10 failed attempts / 15 min per IP (successful logins don't count). */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => env.isTest,
  handler: handler(MESSAGES.TOO_MANY_LOGIN_ATTEMPTS),
});

/** Public CMS reads (pages and images): generous, since the website server fetches them. */
export const publicContentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: handler(MESSAGES.TOO_MANY_REQUESTS),
});
