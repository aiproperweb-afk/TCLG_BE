import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";
import { MESSAGES } from "../constants/messages.js";

export function notFound(req, _res, next) {
  next(ApiError.notFound(`${MESSAGES.ROUTE_NOT_FOUND}: ${req.method} ${req.originalUrl}`));
}

/** Map known library errors to ApiError so clients always get the same shape. */
function normalize(err) {
  if (err instanceof ApiError) return err;

  // Malformed JSON body
  if (err.type === "entity.parse.failed") return ApiError.badRequest("Malformed JSON body");
  if (err.type === "entity.too.large") return new ApiError(413, "Request body too large");

  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.badRequest(MESSAGES.VALIDATION_FAILED, errors);
  }
  if (err instanceof mongoose.Error.CastError) return ApiError.badRequest(`Invalid ${err.path}`);
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? "field";
    return ApiError.conflict(`A record with this ${field} already exists`);
  }

  return new ApiError(err.statusCode ?? err.status ?? 500, MESSAGES.INTERNAL_ERROR);
}

export function errorHandler(err, req, res, _next) {
  const apiError = normalize(err);

  if (apiError.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl}`, err);
  }

  res.status(apiError.statusCode).json({
    success: false,
    message: apiError.message,
    ...(apiError.errors?.length && { errors: apiError.errors }),
    ...(!env.isProd && apiError.statusCode >= 500 && { stack: err.stack }),
  });
}
