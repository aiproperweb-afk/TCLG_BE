import * as pages from "../services/cmsPage.service.js";
import { listAudit } from "../services/cmsAudit.service.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export async function list(_req, res) {
  sendSuccess(res, { message: "Pages retrieved", data: { pages: await pages.listPages() } });
}

export async function get(req, res) {
  const page = await pages.getPage(req.validated.params.id);
  sendSuccess(res, { message: "Page retrieved", data: { page } });
}

export async function create(req, res) {
  const page = await pages.createPage(req.validated.body, req.user._id);
  sendSuccess(res, { statusCode: 201, message: "Page created", data: { page } });
}

/** Wraps the operations that change one page and return its new state. */
const change = (operation, message) => async (req, res) => {
  const page = await operation(req.validated.params.id, req.validated.body, req.user._id);
  sendSuccess(res, { message, data: { page } });
};

export const saveDraft = change(pages.saveDraft, "Draft saved");
export const publish = change(pages.publishPage, "Page published");
export const discardDraft = change(pages.discardDraft, "Draft discarded");
export const unpublish = change(pages.unpublishPage, "Page unpublished");

export async function remove(req, res) {
  await pages.deletePage(req.validated.params.id, req.validated.body, req.user._id);
  sendSuccess(res, { message: "Page deleted" });
}

export async function listVersions(req, res) {
  const versions = await pages.listVersions(req.validated.params.id);
  sendSuccess(res, { message: "Versions retrieved", data: { versions } });
}

export async function getVersion(req, res) {
  const { id, number } = req.validated.params;
  sendSuccess(res, { message: "Version retrieved", data: { version: await pages.getVersion(id, number) } });
}

export async function restoreVersion(req, res) {
  const { id, number } = req.validated.params;
  const page = await pages.restoreVersion(id, number, req.validated.body, req.user._id);
  const message = req.validated.body.publish ? "Version published" : "Version restored to draft";
  sendSuccess(res, { message, data: { page } });
}

export async function activity(req, res) {
  const entries = await listAudit({ page: req.validated.params.id, limit: 50 });
  sendSuccess(res, { message: "Activity retrieved", data: { entries } });
}

export async function getPublished(req, res) {
  const page = await pages.getPublishedPage(req.validated.query.path);
  // Callers may store the response but must revalidate it, so changes appear promptly.
  res.set("Cache-Control", "public, no-cache");
  // "Nothing published" is a normal 200 answer, not an error: HTTP caches (including
  // Next.js's data cache) keep serving an old 200 when revalidation returns a 404,
  // which would leave an unpublished page live.
  sendSuccess(res, {
    message: page ? "Published page retrieved" : "Page not published",
    data: { page: page ?? null },
  });
}
