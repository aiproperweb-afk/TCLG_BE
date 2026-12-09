import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const TIMEOUT_MS = 4000;

/**
 * Tells the website that a CMS page changed, so it drops its cached copy and the next
 * visitor sees the new version straight away. It never throws: the change is already
 * saved, and the site refreshes on its own shortly afterwards if this call fails.
 */
export async function revalidateSite(path) {
  const { url, secret } = env.revalidate;
  if (!url || !secret) return false;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ path }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn(`Website revalidation for ${path} was refused (${res.status})`);
      return false;
    }
    return true;
  } catch (err) {
    logger.warn(`Website revalidation for ${path} failed: ${err.message}`);
    return false;
  }
}
