import { env } from "./src/config/env.js";
import { connectDB, disconnectDB } from "./src/config/db.js";
import { createApp } from "./src/app.js";
import { ensureAdmin } from "./src/services/user.service.js";
import { logger } from "./src/utils/logger.js";

async function start() {
  await connectDB();
  await ensureAdmin(env.admin);

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(`API listening on http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down…`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

process.on("unhandledRejection", (err) => {
  logger.error("Unhandled rejection:", err);
  process.exit(1);
});

start().catch((err) => {
  logger.error("Failed to start server:", err);
  process.exit(1);
});
