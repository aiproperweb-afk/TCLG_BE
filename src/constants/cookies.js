import { env } from "../config/env.js";
import { durationToMs } from "../utils/generateToken.js";

export const COOKIE_NAMES = Object.freeze({
  ACCESS: "access_token",
  REFRESH: "refresh_token",
});

/** Refresh cookie is only sent to the auth endpoints, never to the rest of the API. */
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

const base = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? "strict" : "lax",
};

export const accessCookieOptions = {
  ...base,
  path: "/",
  maxAge: durationToMs(env.jwt.accessExpiresIn),
};

export const refreshCookieOptions = {
  ...base,
  path: REFRESH_COOKIE_PATH,
  maxAge: durationToMs(env.jwt.refreshExpiresIn),
};
