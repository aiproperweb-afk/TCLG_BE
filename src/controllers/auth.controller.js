import * as authService from "../services/auth.service.js";
import { sendSuccess } from "../utils/ApiResponse.js";
import { MESSAGES } from "../constants/messages.js";
import {
  COOKIE_NAMES,
  accessCookieOptions,
  refreshCookieOptions,
} from "../constants/cookies.js";

function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(COOKIE_NAMES.ACCESS, accessToken, accessCookieOptions);
  res.cookie(COOKIE_NAMES.REFRESH, refreshToken, refreshCookieOptions);
}

function clearAuthCookies(res) {
  const { maxAge: _a, ...access } = accessCookieOptions;
  const { maxAge: _r, ...refresh } = refreshCookieOptions;
  res.clearCookie(COOKIE_NAMES.ACCESS, access);
  res.clearCookie(COOKIE_NAMES.REFRESH, refresh);
}

/** POST /api/v1/auth/login */
export async function login(req, res) {
  const { user, accessToken, refreshToken } = await authService.login(req.body);
  setAuthCookies(res, { accessToken, refreshToken });
  // The access token is also returned for clients that prefer an Authorization header.
  // The refresh token stays in its httpOnly cookie only.
  return sendSuccess(res, { message: MESSAGES.LOGIN_SUCCESS, data: { user, accessToken } });
}

/** POST /api/v1/auth/refresh */
export async function refresh(req, res) {
  const token = req.cookies?.[COOKIE_NAMES.REFRESH] ?? req.body?.refreshToken;
  const { user, accessToken, refreshToken } = await authService.refresh(token);
  setAuthCookies(res, { accessToken, refreshToken });
  return sendSuccess(res, { message: MESSAGES.TOKEN_REFRESHED, data: { user, accessToken } });
}

/** POST /api/v1/auth/logout */
export async function logout(req, res) {
  await authService.logout(req.user._id);
  clearAuthCookies(res);
  return sendSuccess(res, { message: MESSAGES.LOGOUT_SUCCESS });
}

/** GET /api/v1/auth/me */
export function me(req, res) {
  return sendSuccess(res, { message: MESSAGES.PROFILE_FETCHED, data: { user: req.user } });
}
