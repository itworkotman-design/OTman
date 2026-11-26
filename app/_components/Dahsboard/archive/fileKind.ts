// Badge label + colour family for a file row in a Files section (see
// FileRow). Extension first (what people recognise), mime type as fallback.
export type FileTone = "pdf" | "doc" | "sheet" | "slides" | "image" | "archive" | "other";

const TONE_BY_EXTENSION: Record<string, FileTone> = {
  pdf: "pdf",
  doc: "doc",
  docx: "doc",
  odt: "doc",
  rtf: "doc",
  txt: "doc",
  xls: "sheet",
  xlsx: "sheet",
  ods: "sheet",
  csv: "sheet",
  ppt: "slides",
  pptx: "slides",
  odp: "slides",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  heic: "image",
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",
};

function fromMime(mimeType: string): { label: string; tone: FileTone } | null {
  if (mimeType === "application/pdf") return { label: "PDF", tone: "pdf" };
  if (mimeType.startsWith("image/")) return { label: mimeType.slice(6).toUpperCase().slice(0, 4) || "IMG", tone: "image" };
  return null;
}

export function fileKind(fileName: string, mimeType: string): { label: string; tone: FileTone } {
  const dot = fileName.lastIndexOf(".");
  const extension = dot > 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toLowerCase() : "";
  if (extension) {
    return { label: extension.toUpperCase().slice(0, 4), tone: TONE_BY_EXTENSION[extension] ?? "other" };
  }
  return fromMime(mimeType) ?? { label: "FILE", tone: "other" };
}

export const FILE_TONE_CLASS: Record<FileTone, string> = {
  pdf: "bg-red-50 text-red-600",
  doc: "bg-blue-50 text-blue-600",
  sheet: "bg-green-50 text-green-700",
  slides: "bg-orange-50 text-orange-600",
  image: "bg-purple-50 text-purple-600",
  archive: "bg-amber-50 text-amber-700",
  other: "bg-black/5 text-textColorSecond",
};
