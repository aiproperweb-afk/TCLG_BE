import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";

export const CSRF_HEADER_NAME = "X-CSRF-Protection";
export const CSRF_HEADER_VALUE = "1";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const isForeignOrigin = (req) => {
  const origin = req.get("origin");
  if (origin !== undefined) return !env.corsOrigins.includes(origin);
  // Without an Origin header, fall back to the browser's Fetch Metadata.
  return req.get("sec-fetch-site") === "cross-site";
};

/**
 * CSRF protection for state-changing requests that rely on the auth cookie.
 *
 * 1. The Origin must be one of CORS_ORIGIN (or absent, for non-browser clients).
 * 2. A custom header is required. HTML forms cannot set it, and scripts on other
 *    origins can only send it after a CORS preflight, which only CORS_ORIGIN passes.
 *
 * Requests that authenticate with a Bearer header are exempt: browsers never attach
 * that credential automatically.
 */
export function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method) || req.headers.authorization?.startsWith("Bearer ")) return next();

  if (isForeignOrigin(req)) {
    logger.warn("Request rejected: origin not allowed", req.get("origin"));
    return next(ApiError.forbidden("Request origin is not allowed"));
  }
  if (req.get(CSRF_HEADER_NAME) !== CSRF_HEADER_VALUE) {
    return next(ApiError.forbidden("CSRF protection header is missing or invalid"));
  }
  return next();
}
