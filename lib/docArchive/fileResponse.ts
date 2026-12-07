// Response headers for serving an archive file's bytes
// (GET /api/archive/files/:id/download). Inline by default so a browser can
// show it (the file preview page embeds it), `attachment` when the user
// asked to download.

// Types a browser would run script from if opened directly on this site — a
// stored-XSS risk for an uploaded file — so these are only ever downloaded.
// (An <img> still renders an SVG served as an attachment, safely: images
// never run script.)
const NEVER_INLINE = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/xml",
  "application/xml",
  "text/javascript",
  "application/javascript",
]);

// Uploads sometimes arrive with no (or a generic) type. For extensions a
// browser can preview, serve the real type so the file opens instead of
// downloading.
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/plain",
  json: "application/json",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

const GENERIC_TYPES = new Set(["", "application/octet-stream", "binary/octet-stream"]);

export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toLowerCase() : "";
}

export function effectiveMimeType(mimeType: string, fileName: string): string {
  const type = mimeType.trim().toLowerCase();
  if (!GENERIC_TYPES.has(type)) return type;
  return TYPE_BY_EXTENSION[fileExtension(fileName)] ?? "application/octet-stream";
}

// `filename=` must stay plain ASCII (non-ASCII header values make the
// Response constructor throw), so the real name goes in RFC 5987's
// `filename*`, which every current browser prefers.
function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export function fileResponseHeaders(
  file: { mimeType: string; fileName: string; sizeBytes: number },
  wantsDownload: boolean,
): Record<string, string> {
  const contentType = effectiveMimeType(file.mimeType, file.fileName);
  const inline = !wantsDownload && !NEVER_INLINE.has(contentType);
  return {
    "Content-Type": contentType,
    "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", file.fileName),
    "Content-Length": String(file.sizeBytes),
  };
}
