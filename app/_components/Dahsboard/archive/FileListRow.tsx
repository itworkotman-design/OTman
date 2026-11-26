"use client";

import { useState, type ReactNode } from "react";
import { FILE_TONE_CLASS, fileKind } from "@/app/_components/Dahsboard/archive/fileKind";
import { takePickedFiles } from "@/app/_components/Dahsboard/archive/takePickedFiles";

// Shared look for Files sections — the read view (ItemContentSections) and
// the editor (ContentSectionCard) render the same rows: type badge, name,
// description underneath, size, and an action on the right.

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function FileBadge({ fileName, mimeType }: { fileName: string; mimeType: string }) {
  const { label, tone } = fileKind(fileName, mimeType);
  return (
    <span
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[10px] font-bold tracking-wide ${FILE_TONE_CLASS[tone]}`}
      aria-hidden="true"
    >
      {label}
    </span>
  );
}

// Bordered list wrapper for the rows below.
export function FileList({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-lineSecondary overflow-hidden rounded-xl border border-lineSecondary">{children}</div>;
}

export function FileListRow({
  fileName,
  mimeType,
  sizeBytes,
  href,
  description,
  below,
  badge,
  actions,
  dashed = false,
}: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  // Opens the file; plain text when absent (an unsaved, not-yet-uploaded file).
  href?: string;
  // Read view: shown under the name.
  description?: string | null;
  // Editor: extra content under the row (the description input).
  below?: ReactNode;
  // Small chip after the name (e.g. "Unsaved").
  badge?: ReactNode;
  actions?: ReactNode;
  dashed?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-2 px-3 py-2.5 transition-colors hover:bg-black/2 ${dashed ? "bg-logoblue/3" : ""}`}>
      <div className="flex items-center gap-3">
        <FileBadge fileName={fileName} mimeType={mimeType} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-textcolor hover:text-logoblue hover:underline">
                {fileName}
              </a>
            ) : (
              <span className="min-w-0 truncate font-medium text-textcolor">{fileName}</span>
            )}
            {badge}
          </div>
          {description ? <p className="truncate text-sm text-textColorThird">{description}</p> : null}
        </div>
        <span className="shrink-0 text-xs text-textColorThird tabular-nums">{formatBytes(sizeBytes)}</span>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {below}
    </div>
  );
}

export const FILE_ICON_BUTTON_CLASS =
  "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40";

// Dashed "+ Add files" box for the editor: click to pick (several at once)
// or drop files onto it.
export function AddFilesDropzone({ locale, onPick }: { locale: string; onPick: (file: File) => void }) {
  const [dragOver, setDragOver] = useState(false);
  return (
    <label
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setDragOver(false);
        for (const file of Array.from(event.dataTransfer.files)) onPick(file);
      }}
      className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed py-5 transition-colors ${
        dragOver ? "border-logoblue bg-logoblue/5 text-logoblue" : "border-lineSecondary text-textColorThird hover:border-logoblue hover:bg-linePrimary/40 hover:text-logoblue"
      }`}
    >
      <span className="text-3xl font-light leading-none">+</span>
      <span className="text-sm font-medium">{locale === "nb" ? "Legg til filer" : "Add files"}</span>
      <span className="text-xs">{locale === "nb" ? "eller slipp dem her" : "or drop them here"}</span>
      <input
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          for (const file of takePickedFiles(event.target)) onPick(file);
        }}
      />
    </label>
  );
}
