import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { createCmsRouter } from "./routes/cms.routes.js";
import { apiLimiter } from "./middleware/rateLimit.middleware.js";
import { errorHandler, notFound } from "./middleware/error.middleware.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // correct client IPs behind one reverse proxy (rate limiting)

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // Allow same-origin / server-to-server requests (no Origin header) and whitelisted origins.
        if (!origin || env.corsOrigins.includes(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  if (!env.isTest) app.use(morgan(env.isProd ? "combined" : "dev"));
  // The CMS parses its own (larger) bodies after authentication, so it is mounted
  // before the small global JSON parser.
  app.use("/api/v1/cms", createCmsRouter());

  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));

  app.use("/api/v1", apiLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
