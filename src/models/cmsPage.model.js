import mongoose from "mongoose";

/** Bump when the stored document format changes, and migrate older pages on read. */
export const CMS_SCHEMA_VERSION = 1;

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null };

const cmsPageSchema = new mongoose.Schema(
  {
    /** Public URL of the page; site-wide areas use the reserved "/_global/..." paths. */
    path: { type: String, required: true, unique: true, trim: true, maxlength: 200 },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    /** "catalog" pages ship with the website; "custom" pages are created in the CMS. */
    kind: { type: String, enum: ["catalog", "custom"], required: true },
    schemaVersion: { type: Number, default: CMS_SCHEMA_VERSION, min: 1 },
    /** Work in progress. `null` means "no changes": the editor starts from published. */
    draft: { type: mongoose.Schema.Types.Mixed, default: null },
    /** The snapshot visitors see. `null` means the built-in page (or a 404) is served. */
    published: { type: mongoose.Schema.Types.Mixed, default: null },
    /** Increases on every change; writes must quote it, so stale editors are refused. */
    revision: { type: Number, default: 0, min: 0 },
    latestVersion: { type: Number, default: 0, min: 0 },
    publishedVersion: { type: Number, default: null },
    publishedAt: { type: Date, default: null },
    draftMediaIds: { type: [String], default: [] },
    publishedMediaIds: { type: [String], default: [] },
    createdBy: userRef,
    updatedBy: userRef,
    publishedBy: userRef,
  },
  // `minimize: false` keeps empty objects, which are meaningful in page data.
  { timestamps: true, minimize: false },
);

export const CmsPage = mongoose.models.CmsPage ?? mongoose.model("CmsPage", cmsPageSchema);
