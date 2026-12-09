import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),

  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  DNS_SERVERS: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  CORS_ORIGIN: z.string().default("http://localhost:3000"),

  // After a CMS publish/unpublish the API asks the website to drop its cached copy of the page.
  // Both must be set for this to happen; otherwise the site refreshes by itself within ~10 seconds
  // (and a CDN in front of it may take longer).
  FRONTEND_REVALIDATE_URL: z.url().optional(),
  REVALIDATE_SECRET: z.string().min(16, "REVALIDATE_SECRET must be at least 16 characters").optional(),

  ADMIN_NAME: z.string().default("Admin"),
  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().min(6).optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

const e = parsed.data;

/** The official website, always allowed to call the API (CORS and CSRF origin checks). */
export const SITE_ORIGINS = Object.freeze(["https://tclgindia.com", "https://www.tclgindia.com"]);

// Browsers send an Origin without a trailing slash or path; accept either form in CORS_ORIGIN.
const normaliseOrigin = (origin) => origin.trim().replace(/\/+$/, "");

const corsOrigins = [
  ...new Set([...SITE_ORIGINS, ...e.CORS_ORIGIN.split(",").map(normaliseOrigin).filter(Boolean)]),
];

export const env = Object.freeze({
  nodeEnv: e.NODE_ENV,
  isProd: e.NODE_ENV === "production",
  isTest: e.NODE_ENV === "test",
  port: e.PORT,
  mongoUri: e.MONGODB_URI,
  dnsServers: e.DNS_SERVERS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [],
  jwt: {
    accessSecret: e.JWT_ACCESS_SECRET,
    refreshSecret: e.JWT_REFRESH_SECRET,
    accessExpiresIn: e.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: e.JWT_REFRESH_EXPIRES_IN,
  },
  corsOrigins: Object.freeze(corsOrigins),
  revalidate: {
    url: e.FRONTEND_REVALIDATE_URL,
    secret: e.REVALIDATE_SECRET,
  },
  admin: {
    name: e.ADMIN_NAME,
    email: e.ADMIN_EMAIL,
    password: e.ADMIN_PASSWORD,
  },
});
