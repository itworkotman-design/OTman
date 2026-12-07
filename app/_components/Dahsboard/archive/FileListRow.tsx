"use client";

import { useState, type ReactNode } from "react";
import { FILE_TONE_CLASS, fileKind, fileRowMeta } from "@/app/_components/Dahsboard/archive/fileKind";
import { takePickedFiles } from "@/app/_components/Dahsboard/archive/takePickedFiles";

// Shared look for Files sections — the read view (ItemContentSections) and
// the editor (ContentSectionCard) render the same rows: type badge, name,
// a detail line (type, size, uploaded when/by whom), the description, and an
// action on the right.

export { formatBytes } from "@/app/_components/Dahsboard/archive/fileKind";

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
  uploadedAt,
  uploadedBy,
  locale,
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
  // Absent for a staged file that isn't uploaded yet.
  uploadedAt?: string | null;
  uploadedBy?: string | null;
  locale: string;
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
          <p className="text-xs text-textColorThird tabular-nums">
            {fileRowMeta({ fileName, mimeType, sizeBytes, uploadedAt, uploadedBy }, locale).join(" · ")}
          </p>
          {description ? <p className="truncate text-sm text-textColorThird">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {below}
    </div>
  );
}

export const FILE_ICON_BUTTON_CLASS =
  "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40";

// Small, explicit "Upload …" button that sits above an Images/Files
// section's content in the editor (replaced the big dashed "+ Add image"
// tile and "+ Add files" box). Click to pick (several at once), or drop
// files onto it. Picking only stages the files via onPick — the actual
// upload runs during Save (ContentSectionList).
export function UploadButton({
  label,
  accept,
  onPick,
}: {
  label: string;
  accept?: string;
  onPick: (file: File) => void;
}) {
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
      className={`inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-logoblue px-4 py-1.5 text-sm font-medium transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-logoblue ${
        dragOver ? "bg-logoblue text-white" : "text-logoblue hover:bg-logoblue hover:text-white"
      }`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M5 20h14" />
      </svg>
      {label}
      <input
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        onChange={(event) => {
          for (const file of takePickedFiles(event.target)) onPick(file);
        }}
      />
    </label>
  );
}
