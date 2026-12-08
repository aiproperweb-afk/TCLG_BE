import { User } from "../models/user.model.js";
import { ROLES } from "../constants/roles.js";
import { logger } from "../utils/logger.js";

/**
 * Create the admin account from env if it doesn't exist yet.
 * Never overwrites an existing account's password (use `npm run seed:admin -- --reset` for that).
 */
export async function ensureAdmin({ name, email, password }, { reset = false } = {}) {
  if (!email || !password) {
    logger.warn("ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin bootstrap");
    return null;
  }

  const existing = await User.findOne({ email: email.toLowerCase() }).select("+password +tokenVersion");

  if (!existing) {
    const admin = await User.create({ name, email, password, role: ROLES.ADMIN });
    logger.info(`Admin account created: ${admin.email}`);
    return admin;
  }

  if (reset) {
    existing.password = password;
    existing.role = ROLES.ADMIN;
    existing.isActive = true;
    existing.tokenVersion += 1; // sign out existing sessions
    await existing.save();
    logger.info(`Admin account reset: ${existing.email}`);
  }

  return existing;
}
