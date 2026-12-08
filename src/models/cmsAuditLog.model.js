import mongoose from "mongoose";

export const CMS_AUDIT_ACTIONS = Object.freeze([
  "page.create",
  "page.save_draft",
  "page.publish",
  "page.unpublish",
  "page.discard_draft",
  "page.restore",
  "page.delete",
  "media.upload",
  "media.update",
  "media.delete",
]);

/** Who changed what in the CMS, and when. Kept for 180 days. */
const cmsAuditLogSchema = new mongoose.Schema(
  {
    action: { type: String, enum: CMS_AUDIT_ACTIONS, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    page: { type: mongoose.Schema.Types.ObjectId, ref: "CmsPage", default: null },
    media: { type: mongoose.Schema.Types.ObjectId, ref: "CmsMedia", default: null },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);

cmsAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });
cmsAuditLogSchema.index({ page: 1, createdAt: -1 });

export const CmsAuditLog =
  mongoose.models.CmsAuditLog ?? mongoose.model("CmsAuditLog", cmsAuditLogSchema);
