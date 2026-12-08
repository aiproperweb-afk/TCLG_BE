import mongoose from "mongoose";

/** An immutable copy of a page as it was published. */
const cmsPageVersionSchema = new mongoose.Schema(
  {
    page: { type: mongoose.Schema.Types.ObjectId, ref: "CmsPage", required: true },
    number: { type: Number, required: true, min: 1 },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    note: { type: String, trim: true, maxlength: 200, default: "" },
    mediaIds: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);

cmsPageVersionSchema.index({ page: 1, number: -1 }, { unique: true });

export const CmsPageVersion =
  mongoose.models.CmsPageVersion ?? mongoose.model("CmsPageVersion", cmsPageVersionSchema);
