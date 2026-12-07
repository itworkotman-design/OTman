import { formatLastModified } from "./types";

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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

const TYPE_NAMES: Record<string, { nb: string; en: string }> = {
  pdf: { nb: "PDF-dokument", en: "PDF document" },
  doc: { nb: "Word-dokument", en: "Word document" },
  docx: { nb: "Word-dokument", en: "Word document" },
  odt: { nb: "Tekstdokument", en: "Text document" },
  rtf: { nb: "Tekstdokument", en: "Text document" },
  txt: { nb: "Tekstfil", en: "Text file" },
  xls: { nb: "Excel-regneark", en: "Excel spreadsheet" },
  xlsx: { nb: "Excel-regneark", en: "Excel spreadsheet" },
  ods: { nb: "Regneark", en: "Spreadsheet" },
  csv: { nb: "CSV-fil", en: "CSV file" },
  ppt: { nb: "PowerPoint-presentasjon", en: "PowerPoint presentation" },
  pptx: { nb: "PowerPoint-presentasjon", en: "PowerPoint presentation" },
  zip: { nb: "ZIP-arkiv", en: "ZIP archive" },
};

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toLowerCase() : "";
}

// The file's type in words for a file row ("Excel spreadsheet", "PNG image"),
// next to the short badge label from fileKind.
export function fileTypeName(fileName: string, mimeType: string, locale: string): string {
  const nb = locale === "nb";
  const extension = extensionOf(fileName);
  const known = TYPE_NAMES[extension] ?? (!extension && mimeType === "application/pdf" ? TYPE_NAMES.pdf : undefined);
  if (known) return nb ? known.nb : known.en;
  if (TONE_BY_EXTENSION[extension] === "image" || (!extension && mimeType.startsWith("image/"))) {
    const name = (extension || mimeType.slice(6)).toUpperCase();
    return nb ? `${name}-bilde` : `${name} image`;
  }
  if (extension) return nb ? `${extension.toUpperCase()}-fil` : `${extension.toUpperCase()} file`;
  return nb ? "Fil" : "File";
}

function formatUploadedAt(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${formatLastModified(iso)} ${hours}:${minutes}`;
}

// The muted detail line under a file's name: type, size, and when/by whom it
// was uploaded. A staged (not yet uploaded) file has no upload part.
export function fileRowMeta(
  file: { fileName: string; mimeType: string; sizeBytes: number; uploadedAt?: string | null; uploadedBy?: string | null },
  locale: string,
): string[] {
  const nb = locale === "nb";
  const parts = [fileTypeName(file.fileName, file.mimeType, locale), formatBytes(file.sizeBytes)];
  const when = file.uploadedAt ? formatUploadedAt(file.uploadedAt) : null;
  if (when) {
    const by = file.uploadedBy ? ` ${nb ? "av" : "by"} ${file.uploadedBy}` : "";
    parts.push(`${nb ? "Lastet opp" : "Uploaded"} ${when}${by}`);
  }
  return parts;
}
