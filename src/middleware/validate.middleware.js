import { ApiError } from "../utils/ApiError.js";
import { MESSAGES } from "../constants/messages.js";

/**
 * Validate `req[source]` against a zod schema and replace it with the parsed
 * (trimmed / coerced / stripped) value.
 */
export const validate =
  (schema, source = "body") =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const errors = result.error.issues.map((i) => ({
        field: i.path.join(".") || undefined,
        message: i.message,
      }));
      return next(ApiError.badRequest(MESSAGES.VALIDATION_FAILED, errors));
    }
    // Express 5 exposes req.query as a getter, so parsed values live in req.validated.
    req.validated = { ...req.validated, [source]: result.data };
    if (source === "body") req.body = result.data;
    next();
  };
