/**
 * Create the admin account from ADMIN_* env vars.
 *
 *   npm run seed:admin              # create if missing
 *   npm run seed:admin -- --reset   # also reset password / re-enable, and sign out all sessions
 */
import { env } from "../src/config/env.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { ensureAdmin } from "../src/services/user.service.js";

const reset = process.argv.includes("--reset");

try {
  await connectDB();
  const admin = await ensureAdmin(env.admin, { reset });
  if (admin) console.log(`✔ Admin ready: ${admin.email}${reset ? " (password reset)" : ""}`);
} catch (err) {
  console.error("✖ Seeding failed:", err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
