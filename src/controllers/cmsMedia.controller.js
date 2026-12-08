import * as media from "../services/cmsMedia.service.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export async function list(req, res) {
  sendSuccess(res, { message: "Media retrieved", data: await media.listMedia(req.validated.query) });
}

export async function upload(req, res) {
  const item = await media.uploadMedia(
    { ...req.validated.query, file: req.body, mimeType: req.get("content-type") },
    req.user._id,
  );
  sendSuccess(res, { statusCode: 201, message: "Image uploaded", data: { media: item } });
}

export async function update(req, res) {
  const item = await media.updateMedia(req.validated.params.id, req.validated.body, req.user._id);
  sendSuccess(res, { message: "Image updated", data: { media: item } });
}

export async function remove(req, res) {
  await media.deleteMedia(req.validated.params.id, req.user._id);
  sendSuccess(res, { message: "Image deleted" });
}

/** Public: serves the bytes. A media id never changes content, so it caches for good. */
export async function file(req, res) {
  const item = await media.getMediaFile(req.validated.params.id);
  res.set({
    "Content-Type": item.mimeType,
    "Cache-Control": "public, max-age=31536000, immutable",
    // The website shows these images from a different origin than the API.
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(item.data);
}
