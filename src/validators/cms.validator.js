import { z } from "zod";
import { RESERVED_SEGMENTS } from "../config/cmsPages.js";

const objectId = z.string().regex(/^[a-f0-9]{24}$/, "Invalid identifier");
const revision = z.number({ error: "revision is required" }).int().min(0);

export const idParamsSchema = z.strictObject({ id: objectId });

export const versionParamsSchema = z.strictObject({
  id: objectId,
  number: z.coerce.number().int().min(1),
});

const PATH_PATTERN = /^(\/[a-z0-9]+(-[a-z0-9]+)*){1,4}$/;

const customPathSchema = z
  .string()
  .trim()
  .max(120, "Address is too long")
  .regex(PATH_PATTERN, "Use a path such as /spring-offer (lowercase letters, numbers, hyphens)")
  .refine((path) => !RESERVED_SEGMENTS.includes(path.split("/")[1]), {
    error: "This address is used by the website itself",
  });

export const createPageSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(150, "Title is too long"),
  path: customPathSchema,
});

// `data` is checked by the document validator, which reports its own field paths.
export const saveDraftSchema = z.strictObject({
  revision,
  data: z.record(z.string(), z.unknown(), { error: "data is required" }),
});

export const publishSchema = z.strictObject({
  revision,
  data: z.record(z.string(), z.unknown()).optional(),
  note: z.string().trim().max(200).optional(),
});

export const revisionSchema = z.strictObject({ revision });

export const restoreSchema = z.strictObject({ revision, publish: z.boolean().default(false) });

/** Public page addresses, including the reserved site-wide areas. */
export const publicPageQuerySchema = z.strictObject({
  path: z
    .string()
    .max(200)
    .regex(/^\/([A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*)?$/, "Invalid page path"),
});

export const mediaListQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

const altText = z.string().trim().max(300, "Description is too long");

export const mediaUploadQuerySchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "File name is required")
    .max(150, "File name is too long")
    // Only a display name: strip any directory part a client might send.
    .transform((name) => name.split(/[\\/]/).pop() || "image"),
  alt: altText.default(""),
});

export const mediaUpdateSchema = z.strictObject({ alt: altText });
