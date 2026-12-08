import { CmsAuditLog } from "../models/cmsAuditLog.model.js";
import { logger } from "../utils/logger.js";

/**
 * Records a CMS change. Failure to write the audit entry is logged but never
 * undoes or blocks the change itself.
 */
export async function recordAudit(action, userId, { page = null, media = null, details = {} } = {}) {
  logger.info(`CMS ${action}`, { user: String(userId), page: page && String(page), media: media && String(media), ...details });
  try {
    await CmsAuditLog.create({ action, user: userId, page, media, details });
  } catch (err) {
    logger.error("Could not write CMS audit entry", err);
  }
}

export async function listAudit({ page: pageId, limit = 50 } = {}) {
  const filter = pageId ? { page: pageId } : {};
  const entries = await CmsAuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("user", "name email")
    .lean();
  return entries.map(({ _id, action, user, page, media, details, createdAt }) => ({
    id: String(_id),
    action,
    user: user ? { name: user.name, email: user.email } : null,
    page: page ? String(page) : null,
    media: media ? String(media) : null,
    details,
    createdAt,
  }));
}
