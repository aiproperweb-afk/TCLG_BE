import bcrypt from "bcryptjs";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/generateToken.js";
import { MESSAGES } from "../constants/messages.js";

// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("timing-safe-dummy-password", 12);

function issueTokens(user) {
  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
  };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+password +tokenVersion");

  const valid = user ? await user.comparePassword(password) : await bcrypt.compare(password, DUMMY_HASH);
  if (!user || !valid) throw ApiError.unauthorized(MESSAGES.INVALID_CREDENTIALS);
  if (!user.isActive) throw ApiError.forbidden(MESSAGES.ACCOUNT_DISABLED);

  user.lastLoginAt = new Date();
  await user.save();

  return { user, ...issueTokens(user) };
}

/** Exchange a valid refresh token for a fresh access + refresh pair (rotation). */
export async function refresh(refreshToken) {
  if (!refreshToken) throw ApiError.unauthorized(MESSAGES.REFRESH_INVALID);

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw ApiError.unauthorized(MESSAGES.REFRESH_INVALID);
  }

  const user = await User.findById(payload.sub).select("+tokenVersion");
  if (!user || user.tokenVersion !== payload.tv) throw ApiError.unauthorized(MESSAGES.REFRESH_INVALID);
  if (!user.isActive) throw ApiError.forbidden(MESSAGES.ACCOUNT_DISABLED);

  return { user, ...issueTokens(user) };
}

/** Revoke every refresh token issued to this user. */
export async function logout(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}
