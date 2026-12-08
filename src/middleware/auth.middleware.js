import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/generateToken.js";
import { COOKIE_NAMES } from "../constants/cookies.js";
import { MESSAGES } from "../constants/messages.js";

function extractToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7).trim();
  return req.cookies?.[COOKIE_NAMES.ACCESS];
}

/** Requires a valid access token (Bearer header or httpOnly cookie). Sets req.user. */
export async function protect(req, _res, next) {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized(MESSAGES.AUTH_REQUIRED);

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw ApiError.unauthorized(MESSAGES.TOKEN_INVALID);
  }

  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized(MESSAGES.TOKEN_INVALID);
  if (!user.isActive) throw ApiError.forbidden(MESSAGES.ACCOUNT_DISABLED);

  req.user = user;
  next();
}

/** Restrict a route to the given roles. Use after `protect`. */
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw ApiError.forbidden(MESSAGES.FORBIDDEN);
    next();
  };
