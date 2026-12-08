import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

const ISSUER = "tglg-api";

export function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
    issuer: ISSUER,
  });
}

/** `tv` (token version) lets us revoke every refresh token for a user by bumping it. */
export function signRefreshToken(user) {
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
    issuer: ISSUER,
  });
}

export const verifyAccessToken = (token) => jwt.verify(token, env.jwt.accessSecret, { issuer: ISSUER });
export const verifyRefreshToken = (token) => jwt.verify(token, env.jwt.refreshSecret, { issuer: ISSUER });

/** Convert a jsonwebtoken duration ("15m", "7d", 3600) to milliseconds for cookie maxAge. */
export function durationToMs(value) {
  if (typeof value === "number" || /^\d+$/.test(value)) return Number(value) * 1000;
  const match = /^(\d+)\s*(s|m|h|d|w)$/i.exec(value);
  if (!match) throw new Error(`Unsupported duration: ${value}`);
  const unit = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[match[2].toLowerCase()];
  return Number(match[1]) * unit;
}
