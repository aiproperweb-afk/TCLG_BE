import { CmsMedia } from "../models/cmsMedia.model.js";
import { CmsPage } from "../models/cmsPage.model.js";
import { CmsPageVersion } from "../models/cmsPageVersion.model.js";
import { ApiError } from "../utils/ApiError.js";
import { recordAudit } from "./cmsAudit.service.js";

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

const startsWith = (buffer, bytes, offset = 0) =>
  bytes.every((byte, index) => buffer[offset + index] === byte);

const ascii = (text) => [...Buffer.from(text, "ascii")];

/**
 * The file's own signature must match its declared type. SVG is deliberately
 * absent: it can carry scripts.
 */
const SIGNATURES = {
  "image/png": (file) => startsWith(file, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": (file) => startsWith(file, [0xff, 0xd8, 0xff]),
  "image/gif": (file) => startsWith(file, ascii("GIF87a")) || startsWith(file, ascii("GIF89a")),
  "image/webp": (file) => startsWith(file, ascii("RIFF")) && startsWith(file, ascii("WEBP"), 8),
  "image/avif": (file) =>
    startsWith(file, ascii("ftypavif"), 4) || startsWith(file, ascii("ftypavis"), 4),
};

export const ALLOWED_MEDIA_TYPES = Object.freeze(Object.keys(SIGNATURES));

/** Reads pixel dimensions from the headers of common formats; null when unknown. */
export function readDimensions(file, mimeType) {
  try {
    if (mimeType === "image/png") return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
    if (mimeType === "image/gif") return { width: file.readUInt16LE(6), height: file.readUInt16LE(8) };
    if (mimeType === "image/webp") {
      const chunk = file.toString("ascii", 12, 16);
      if (chunk === "VP8X") return { width: 1 + file.readUIntLE(24, 3), height: 1 + file.readUIntLE(27, 3) };
      if (chunk === "VP8 ") return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = file.readUInt32LE(21);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
      }
    }
    if (mimeType === "image/jpeg") {
      let offset = 2;
      while (offset < file.length) {
        if (file[offset] !== 0xff) break;
        const marker = file[offset + 1];
        const size = file.readUInt16BE(offset + 2);
        // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the frame size.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: file.readUInt16BE(offset + 5), width: file.readUInt16BE(offset + 7) };
        }
        offset += 2 + size;
      }
    }
  } catch {
    // Truncated or unusual header: dimensions are optional.
  }
  return { width: null, height: null };
}

export const uploadMedia = async ({ file, mimeType, name, alt }, userId) => {
  if (!Buffer.isBuffer(file) || file.length === 0) {
    throw ApiError.badRequest("Send a PNG, JPEG, WebP, GIF or AVIF image as the request body (up to 5 MB)");
  }
  if (!SIGNATURES[mimeType]?.(file)) {
    throw ApiError.badRequest("The file is not a valid image of the declared type");
  }

  const { width, height } = readDimensions(file, mimeType);
  const media = await CmsMedia.create({
    name,
    alt,
    mimeType,
    size: file.length,
    width,
    height,
    data: file,
    uploadedBy: userId,
  });
  await recordAudit("media.upload", userId, { media: media._id, details: { name, size: file.length } });
  return media.toSummary();
};

export const listMedia = async ({ page, limit }) => {
  const [items, total] = await Promise.all([
    CmsMedia.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    CmsMedia.countDocuments(),
  ]);
  return { items: items.map((item) => item.toSummary()), total, page, limit };
};

export const updateMedia = async (id, { alt }, userId) => {
  const media = await CmsMedia.findByIdAndUpdate(
    id,
    { $set: { alt } },
    { returnDocument: "after", runValidators: true },
  );
  if (!media) throw ApiError.notFound("Image not found");
  await recordAudit("media.update", userId, { media: id });
  return media.toSummary();
};

/** Refuses to remove an image that a draft, live page or old version still shows. */
export const deleteMedia = async (id, userId) => {
  const [page, version] = await Promise.all([
    CmsPage.findOne({ $or: [{ draftMediaIds: id }, { publishedMediaIds: id }] }).select("title"),
    CmsPageVersion.exists({ mediaIds: id }),
  ]);
  if (page) throw ApiError.conflict(`This image is used on the page "${page.title}"`);
  if (version) throw ApiError.conflict("This image is used by a version in a page history");

  const removed = await CmsMedia.findByIdAndDelete(id);
  if (!removed) throw ApiError.notFound("Image not found");
  await recordAudit("media.delete", userId, { media: id, details: { name: removed.name } });
};

export const getMediaFile = async (id) => {
  const media = await CmsMedia.findById(id).select("+data mimeType size");
  if (!media) throw ApiError.notFound("Image not found");
  return media;
};
