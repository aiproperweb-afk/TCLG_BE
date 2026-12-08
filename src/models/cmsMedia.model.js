import mongoose from "mongoose";

/**
 * Images uploaded through the CMS. The bytes live in MongoDB, so uploads survive
 * restarts and redeployments without an extra storage service.
 */
const cmsMediaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    alt: { type: String, trim: true, maxlength: 300, default: "" },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    data: { type: Buffer, required: true, select: false },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

cmsMediaSchema.index({ createdAt: -1 });

cmsMediaSchema.methods.toSummary = function toSummary() {
  return {
    id: this.id,
    ref: `media:${this.id}`,
    name: this.name,
    alt: this.alt,
    mimeType: this.mimeType,
    size: this.size,
    width: this.width,
    height: this.height,
    createdAt: this.createdAt,
  };
};

export const CmsMedia = mongoose.models.CmsMedia ?? mongoose.model("CmsMedia", cmsMediaSchema);
