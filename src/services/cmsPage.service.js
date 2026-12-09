import mongoose from "mongoose";
import { CATALOG_PAGES } from "../config/cmsPages.js";
import { CmsMedia } from "../models/cmsMedia.model.js";
import { CMS_SCHEMA_VERSION, CmsPage } from "../models/cmsPage.model.js";
import { CmsPageVersion } from "../models/cmsPageVersion.model.js";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";
import { collectMediaIds, validateDocument } from "../validators/cmsDocument.schema.js";
import { recordAudit } from "./cmsAudit.service.js";
import { revalidateSite } from "./siteRevalidate.service.js";

export const MAX_VERSIONS_PER_PAGE = 50;

const CONFLICT_MESSAGE =
  "This page was changed in another session. Reload it to continue from the latest version";

const catalogByPath = new Map(CATALOG_PAGES.map((page) => [page.path, page]));

const toDetail = (page) => ({
  id: page.id,
  path: page.path,
  title: page.title,
  kind: page.kind,
  group: catalogByPath.get(page.path)?.group ?? "Custom pages",
  schemaVersion: page.schemaVersion ?? CMS_SCHEMA_VERSION,
  revision: page.revision,
  draft: page.draft,
  published: page.published,
  publishedAt: page.publishedAt,
  publishedVersion: page.publishedVersion,
  updatedAt: page.updatedAt,
});

const findPage = async (id) => {
  const page = await CmsPage.findById(id);
  if (!page) throw ApiError.notFound("Page not found");
  return page;
};

/** Validates a document and confirms that every uploaded file it uses exists. */
const prepareDocument = async (input) => {
  const { data, issues } = validateDocument(input);
  if (issues) throw ApiError.badRequest("Page content is invalid", issues);

  const mediaIds = [...collectMediaIds(data)];
  if (mediaIds.length > 0) {
    const found = await CmsMedia.countDocuments({ _id: { $in: mediaIds } });
    if (found !== mediaIds.length) {
      throw ApiError.badRequest("The page refers to an image that is no longer in the library");
    }
  }
  return { data, mediaIds };
};

/**
 * Applies a change only if nobody else has changed the page since `revision`.
 * One atomic update per change, so a page is never half-published.
 */
const applyChange = async (id, revision, changes, userId) => {
  const page = await CmsPage.findOneAndUpdate(
    { _id: id, revision },
    { $set: { ...changes, updatedBy: userId }, $inc: { revision: 1 } },
    { returnDocument: "after", runValidators: true },
  );
  if (page) return toDetail(page);

  await findPage(id);
  throw ApiError.conflict(CONFLICT_MESSAGE);
};

/** Creates the records of built-in pages that do not have one yet. Never touches existing ones. */
export const ensureCatalogPages = async () => {
  await CmsPage.init();
  await CmsPage.bulkWrite(
    CATALOG_PAGES.map(({ path, title }) => ({
      updateOne: {
        filter: { path },
        update: { $setOnInsert: { path, title, kind: "catalog", schemaVersion: CMS_SCHEMA_VERSION } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
};

export const listPages = async () => {
  await ensureCatalogPages();
  const pages = await CmsPage.aggregate([
    {
      $project: {
        path: 1,
        title: 1,
        kind: 1,
        revision: 1,
        publishedAt: 1,
        publishedVersion: 1,
        updatedAt: 1,
        hasDraft: { $ne: [{ $ifNull: ["$draft", null] }, null] },
        isPublished: { $ne: [{ $ifNull: ["$published", null] }, null] },
      },
    },
  ]);

  const order = new Map(CATALOG_PAGES.map((page, index) => [page.path, index]));
  const position = (page) => order.get(page.path) ?? CATALOG_PAGES.length;

  return pages
    .sort((a, b) => position(a) - position(b) || a.path.localeCompare(b.path))
    .map(({ _id, ...page }) => ({
      id: String(_id),
      ...page,
      group: catalogByPath.get(page.path)?.group ?? "Custom pages",
    }));
};

export const getPage = async (id) => toDetail(await findPage(id));

export const createPage = async ({ title, path }, userId) => {
  await CmsPage.init();
  if (await CmsPage.exists({ path })) {
    throw ApiError.conflict("A page with this address already exists");
  }
  const page = await CmsPage.create({
    title,
    path,
    kind: "custom",
    createdBy: userId,
    updatedBy: userId,
  });
  await recordAudit("page.create", userId, { page: page._id, details: { path } });
  return toDetail(page);
};

export const saveDraft = async (id, { revision, data }, userId) => {
  const document = await prepareDocument(data);
  const page = await applyChange(
    id,
    revision,
    { draft: document.data, draftMediaIds: document.mediaIds, schemaVersion: CMS_SCHEMA_VERSION },
    userId,
  );
  await recordAudit("page.save_draft", userId, { page: id, details: { revision: page.revision } });
  return page;
};

const pruneVersions = (pageId, latest) =>
  CmsPageVersion.deleteMany({ page: pageId, number: { $lte: latest - MAX_VERSIONS_PER_PAGE } });

/** Makes a document live and records it in the version history. */
export const publishPage = async (id, { revision, data, note = "" }, userId, action = "page.publish") => {
  const current = await findPage(id);
  const input = data ?? current.draft ?? current.published;
  if (!input) throw ApiError.badRequest("There is nothing to publish yet");

  const document = await prepareDocument(input);
  if (document.data.content.length === 0) {
    throw ApiError.badRequest("Add at least one block before publishing");
  }

  const number = current.latestVersion + 1;
  const page = await applyChange(
    id,
    revision,
    {
      published: document.data,
      publishedMediaIds: document.mediaIds,
      publishedAt: new Date(),
      publishedVersion: number,
      publishedBy: userId,
      latestVersion: number,
      schemaVersion: CMS_SCHEMA_VERSION,
      draft: null,
      draftMediaIds: [],
    },
    userId,
  );

  try {
    await CmsPageVersion.create({
      page: id,
      number,
      note,
      data: document.data,
      mediaIds: document.mediaIds,
      createdBy: userId,
    });
    await pruneVersions(id, number);
  } catch (err) {
    // The page is live; only its history entry is missing.
    logger.error("Could not record CMS page version", err);
  }

  await recordAudit(action, userId, { page: id, details: { version: number, note } });
  await revalidateSite(current.path);
  return page;
};

export const discardDraft = async (id, { revision }, userId) => {
  const page = await applyChange(id, revision, { draft: null, draftMediaIds: [] }, userId);
  await recordAudit("page.discard_draft", userId, { page: id });
  return page;
};

/** Takes a page offline. Its content is kept as a draft so nothing is lost. */
export const unpublishPage = async (id, { revision }, userId) => {
  const current = await findPage(id);
  if (!current.published) throw ApiError.badRequest("This page is not published");

  const keepDraft = current.draft !== null;
  const page = await applyChange(
    id,
    revision,
    {
      published: null,
      publishedMediaIds: [],
      publishedAt: null,
      publishedVersion: null,
      publishedBy: null,
      draft: keepDraft ? current.draft : current.published,
      draftMediaIds: keepDraft ? current.draftMediaIds : current.publishedMediaIds,
    },
    userId,
  );
  await recordAudit("page.unpublish", userId, { page: id });
  await revalidateSite(current.path);
  return page;
};

export const listVersions = async (id) => {
  await findPage(id);
  const versions = await CmsPageVersion.find({ page: id })
    .sort({ number: -1 })
    .select("number note createdAt createdBy")
    .populate("createdBy", "name")
    .lean();

  return versions.map(({ number, note, createdAt, createdBy }) => ({
    number,
    note,
    createdAt,
    createdBy: createdBy?.name ?? "Removed administrator",
  }));
};

export const getVersion = async (id, number) => {
  const version = await CmsPageVersion.findOne({ page: id, number }).lean();
  if (!version) throw ApiError.notFound("Version not found");
  return {
    number: version.number,
    note: version.note,
    createdAt: version.createdAt,
    data: version.data,
  };
};

/** Rolls back: copies an old version into the draft, or publishes it straight away. */
export const restoreVersion = async (id, number, { revision, publish }, userId) => {
  const { data } = await getVersion(id, number);
  if (!publish) {
    const page = await saveDraft(id, { revision, data }, userId);
    await recordAudit("page.restore", userId, { page: id, details: { version: number, publish } });
    return page;
  }
  return publishPage(id, { revision, data, note: `Rolled back to version ${number}` }, userId, "page.restore");
};

export const deletePage = async (id, { revision }, userId) => {
  const current = await findPage(id);
  if (current.kind !== "custom") {
    throw ApiError.badRequest("Built-in pages cannot be deleted. Unpublish the page instead");
  }
  const removed = await CmsPage.findOneAndDelete({ _id: id, revision });
  if (!removed) throw ApiError.conflict(CONFLICT_MESSAGE);

  await CmsPageVersion.deleteMany({ page: id });
  await recordAudit("page.delete", userId, { page: id, details: { path: current.path } });
  await revalidateSite(current.path);
};

/** The public view of a page: published content only, never the draft. */
export const getPublishedPage = async (path) => {
  const page = await CmsPage.findOne({ path: { $eq: path } })
    .select("path title published publishedAt publishedVersion")
    .lean();
  if (!page?.published) return null;

  return {
    path: page.path,
    title: page.title,
    data: page.published,
    version: page.publishedVersion,
    publishedAt: page.publishedAt,
  };
};

export const isValidObjectId = (id) => mongoose.isValidObjectId(id);
