import express, { Router } from "express";
import * as mediaController from "../controllers/cmsMedia.controller.js";
import * as pageController from "../controllers/cmsPage.controller.js";
import { authorize, protect } from "../middleware/auth.middleware.js";
import { csrfProtection } from "../middleware/csrf.middleware.js";
import { publicContentLimiter } from "../middleware/rateLimit.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../constants/roles.js";
import { ALLOWED_MEDIA_TYPES, MAX_MEDIA_BYTES } from "../services/cmsMedia.service.js";
import {
  createPageSchema,
  idParamsSchema,
  mediaListQuerySchema,
  mediaUpdateSchema,
  mediaUploadQuerySchema,
  publicPageQuerySchema,
  publishSchema,
  restoreSchema,
  revisionSchema,
  saveDraftSchema,
  versionParamsSchema,
} from "../validators/cms.validator.js";

/** Leaves room for the 900 kB document limit plus the request envelope. */
const PAGE_BODY_LIMIT = "1mb";

/** Read-only endpoints used by the public website. */
function createPublicRouter() {
  const router = Router();
  router.use(publicContentLimiter);
  router.get("/pages", validate(publicPageQuerySchema, "query"), pageController.getPublished);
  router.get("/media/:id", validate(idParamsSchema, "params"), mediaController.file);
  return router;
}

function createPageRouter() {
  const router = Router();
  const byId = validate(idParamsSchema, "params");
  const byVersion = validate(versionParamsSchema, "params");
  // Parsed only after authentication, so anonymous callers cannot send large bodies.
  const json = express.json({ limit: PAGE_BODY_LIMIT });
  const write = (schema) => [json, validate(schema)];

  router.get("/", pageController.list);
  router.post("/", write(createPageSchema), pageController.create);
  router.get("/:id", byId, pageController.get);
  router.delete("/:id", byId, write(revisionSchema), pageController.remove);
  router.put("/:id/draft", byId, write(saveDraftSchema), pageController.saveDraft);
  router.patch("/:id/draft", byId, write(saveDraftSchema), pageController.saveDraft);
  router.post("/:id/publish", byId, write(publishSchema), pageController.publish);
  router.post("/:id/unpublish", byId, write(revisionSchema), pageController.unpublish);
  router.post("/:id/discard-draft", byId, write(revisionSchema), pageController.discardDraft);
  router.get("/:id/activity", byId, pageController.activity);
  router.get("/:id/versions", byId, pageController.listVersions);
  router.get("/:id/versions/:number", byVersion, pageController.getVersion);
  router.post("/:id/versions/:number/restore", byVersion, write(restoreSchema), pageController.restoreVersion);
  return router;
}

function createMediaRouter() {
  const router = Router();
  const byId = validate(idParamsSchema, "params");

  router.get("/", validate(mediaListQuerySchema, "query"), mediaController.list);
  router.post(
    "/",
    validate(mediaUploadQuerySchema, "query"),
    express.raw({ type: [...ALLOWED_MEDIA_TYPES], limit: MAX_MEDIA_BYTES }),
    mediaController.upload,
  );
  router.patch("/:id", byId, express.json({ limit: "10kb" }), validate(mediaUpdateSchema), mediaController.update);
  router.delete("/:id", byId, mediaController.remove);
  return router;
}

/**
 * Mounted before the app's small global JSON parser: CMS routes parse their own
 * (larger) bodies, and only after authentication.
 */
export function createCmsRouter() {
  const router = Router();
  const admin = Router();

  admin.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  admin.use(protect, authorize(ROLES.ADMIN), csrfProtection);
  admin.use("/pages", createPageRouter());
  admin.use("/media", createMediaRouter());

  router.use("/public", createPublicRouter());
  router.use("/admin", admin);
  return router;
}
