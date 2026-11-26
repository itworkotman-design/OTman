"use client";

import { useState } from "react";
import type { ArchiveContentSectionType } from "@prisma/client";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ContentSectionTypeIcon } from "@/app/_components/Dahsboard/archive/ContentSectionTypeIcon";
import { ImagePreviewGrid } from "@/app/_components/Dahsboard/archive/ImagePreviewGrid";
import { TextFieldsPanel, type TextFieldsPanelHandle } from "@/app/_components/Dahsboard/archive/TextFieldsPanel";
import { SpreadsheetPanel, type SpreadsheetPanelHandle } from "@/app/_components/Dahsboard/archive/SpreadsheetPanel";
import { TitlePanel, type TitlePanelHandle } from "@/app/_components/Dahsboard/archive/TitlePanel";
import { YoutubeEmbedPanel, type YoutubeEmbedPanelHandle } from "@/app/_components/Dahsboard/archive/YoutubeEmbedPanel";
import { getContentSectionLabel } from "@/lib/docArchive/contentSectionLabels";
import { takePickedFiles } from "@/app/_components/Dahsboard/archive/takePickedFiles";
import { AddFilesDropzone, FILE_ICON_BUTTON_CLASS, FileList, FileListRow } from "@/app/_components/Dahsboard/archive/FileListRow";

// `key` is what dnd-kit/React reconciliation use — stable for a section's
// whole lifetime. `id` is the real, server-side id and is `null` for a
// pending section that Save hasn't created yet (see ContentSectionList's
// staging model). Keeping these separate means a pending section never
// remounts (and never loses staged text-field/spreadsheet/upload state) the
// moment Save resolves it to a real id.
export type ArchiveContentSectionRow = {
  key: string;
  id: string | null;
  type: ArchiveContentSectionType;
  position: number;
};

export type ArchiveContentFileRow = {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sectionId: string | null;
  description: string | null;
};

// A file/image staged locally by the user but not yet uploaded — created the
// moment a file is picked, only actually sent to the server during Save's
// upload phase. `previewUrl` (an object URL) is only set for images.
// `description` is editable while still staged, and travels along in the
// same upload request once Save runs (see ContentSectionList's
// uploadFileXhr) — the description and the file itself land together in one
// request instead of a separate PATCH after the fact.
export type PendingUploadRow = {
  tempId: string;
  file: File;
  previewUrl?: string;
  description: string;
};


type Props = {
  section: ArchiveContentSectionRow;
  index: number;
  total: number;
  locale: string;
  files: ArchiveContentFileRow[];
  pendingUploads: PendingUploadRow[];
  onMove: (key: string, direction: "up" | "down") => void;
  onDelete: (key: string) => void;
  onStageUpload: (sectionKey: string, file: File) => void;
  onDiscardPendingUpload: (tempId: string) => void;
  onDeleteFile: (fileId: string) => void;
  onDescriptionChange: (fileId: string, description: string) => void;
  onStageDescriptionChange: (tempId: string, description: string) => void;
  textFieldsHandleRef?: (sectionKey: string, handle: TextFieldsPanelHandle | null) => void;
  onTextFieldsDirtyChange?: (sectionKey: string, dirty: boolean) => void;
  spreadsheetHandleRef?: (sectionKey: string, handle: SpreadsheetPanelHandle | null) => void;
  onSpreadsheetDirtyChange?: (sectionKey: string, dirty: boolean) => void;
  titleHandleRef?: (sectionKey: string, handle: TitlePanelHandle | null) => void;
  onTitleDirtyChange?: (sectionKey: string, dirty: boolean) => void;
  youtubeEmbedHandleRef?: (sectionKey: string, handle: YoutubeEmbedPanelHandle | null) => void;
  onYoutubeEmbedDirtyChange?: (sectionKey: string, dirty: boolean) => void;
};

export function ContentSectionCard({
  section,
  index,
  total,
  locale,
  files,
  pendingUploads,
  onMove,
  onDelete,
  onStageUpload,
  onDiscardPendingUpload,
  onDeleteFile,
  onDescriptionChange,
  onStageDescriptionChange,
  textFieldsHandleRef,
  onTextFieldsDirtyChange,
  spreadsheetHandleRef,
  onSpreadsheetDirtyChange,
  titleHandleRef,
  onTitleDirtyChange,
  youtubeEmbedHandleRef,
  onYoutubeEmbedDirtyChange,
}: Props) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Header element the Title editor portals its toolbar into (state, not a
  // ref, so the editor re-renders once the slot exists).
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const label = getContentSectionLabel(section.type, locale);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.key });
  const style = { transform: CSS.Transform.toString(transform), transition };

  function handleDeleteClick() {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    onDelete(section.key);
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`customContainer p-0! ${isDragging ? "opacity-50" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-lineSecondary px-2 py-1.5">
        <button
          type="button"
          aria-label={locale === "nb" ? "Dra for å endre rekkefølge" : "Drag to reorder"}
          className="cursor-grab px-1 text-textColorSecond"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <ContentSectionTypeIcon type={section.type} className="h-5 w-5 shrink-0 text-logoblue" />
          <span className="font-semibold text-logoblue">{label.name}</span>
          {section.id === null && (
            <span className="rounded-full bg-logoblue/10 px-2 py-0.5 text-xs font-normal text-logoblue">
              {locale === "nb" ? "Ikke lagret" : "Unsaved"}
            </span>
          )}
        </div>

        {/* Formatting toolbar slot, right of the section name — the Title
            editor renders its toolbar here (RichTextEditorField's
            toolbarTarget) instead of in its own row above the text. */}
        <div ref={setToolbarSlot} className="flex min-w-0 items-center empty:hidden" />

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label={locale === "nb" ? "Flytt opp" : "Move up"}
            disabled={index === 0}
            className="customButtonDefault !px-2 !py-1 text-xs"
            onClick={() => onMove(section.key, "up")}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={locale === "nb" ? "Flytt ned" : "Move down"}
            disabled={index === total - 1}
            className="customButtonDefault !px-2 !py-1 text-xs"
            onClick={() => onMove(section.key, "down")}
          >
            ↓
          </button>
          <button
            type="button"
            className={`customButtonDefault !px-2 !py-1 text-xs ${confirmingDelete ? "bg-red-100 text-red-700" : ""}`}
            onClick={handleDeleteClick}
          >
            {confirmingDelete ? (locale === "nb" ? "Bekreft sletting" : "Confirm delete") : locale === "nb" ? "Slett" : "Delete"}
          </button>
          {confirmingDelete ? (
            <button
              type="button"
              className="customButtonDefault !px-2 !py-1 text-xs"
              onClick={() => setConfirmingDelete(false)}
            >
              {locale === "nb" ? "Avbryt" : "Cancel"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="px-3 py-2.5">
        {section.type === "TITLE" ? (
          <TitlePanel
            ref={(handle) => titleHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            toolbarTarget={toolbarSlot}
            onDirtyChange={(dirty) => onTitleDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "TEXT_FIELDS" ? (
          <TextFieldsPanel
            ref={(handle) => textFieldsHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            onDirtyChange={(dirty) => onTextFieldsDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "SPREADSHEET" ? (
          <SpreadsheetPanel
            ref={(handle) => spreadsheetHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            onDirtyChange={(dirty) => onSpreadsheetDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "YOUTUBE" ? (
          <YoutubeEmbedPanel
            ref={(handle) => youtubeEmbedHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            onDirtyChange={(dirty) => onYoutubeEmbedDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "IMAGES" ? (
          <div>
            <ImagePreviewGrid
              images={files.map((f) => ({
                id: f.id,
                src: `/api/archive/files/${f.id}/download`,
                alt: f.originalFileName,
                description: f.description,
              }))}
              downloadable={false}
              onDeleteImage={onDeleteFile}
              onDescriptionChange={onDescriptionChange}
              leading={<AddImageTile locale={locale} onPick={(file) => onStageUpload(section.key, file)} />}
              trailing={pendingUploads.map((pending) => (
                <PendingImageTile
                  key={pending.tempId}
                  locale={locale}
                  pending={pending}
                  onDiscard={() => onDiscardPendingUpload(pending.tempId)}
                  onDescriptionChange={(value) => onStageDescriptionChange(pending.tempId, value)}
                />
              ))}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {(files.length > 0 || pendingUploads.length > 0) && (
              <FileList>
                {files.map((file) => (
                  <FileListRow
                    key={file.id}
                    fileName={file.originalFileName}
                    mimeType={file.mimeType}
                    sizeBytes={file.sizeBytes}
                    href={`/api/archive/files/${file.id}/download`}
                    actions={
                      <button
                        type="button"
                        className={`${FILE_ICON_BUTTON_CLASS} text-textColorThird hover:bg-red-50 hover:text-red-600`}
                        onClick={() => onDeleteFile(file.id)}
                        aria-label={locale === "nb" ? "Slett" : "Delete"}
                        title={locale === "nb" ? "Slett" : "Delete"}
                      >
                        <TrashGlyph />
                      </button>
                    }
                    below={
                      <FileDescriptionInput
                        locale={locale}
                        description={file.description}
                        onChange={(value) => onDescriptionChange(file.id, value)}
                      />
                    }
                  />
                ))}
                {pendingUploads.map((pending) => (
                  <FileListRow
                    key={pending.tempId}
                    dashed
                    fileName={pending.file.name}
                    mimeType={pending.file.type}
                    sizeBytes={pending.file.size}
                    badge={
                      <span className="shrink-0 rounded-full bg-logoblue/10 px-2 py-0.5 text-xs font-normal text-logoblue">
                        {locale === "nb" ? "Ikke lagret" : "Unsaved"}
                      </span>
                    }
                    actions={
                      <button
                        type="button"
                        className={`${FILE_ICON_BUTTON_CLASS} text-textColorThird hover:bg-red-50 hover:text-red-600`}
                        onClick={() => onDiscardPendingUpload(pending.tempId)}
                        aria-label={locale === "nb" ? "Forkast" : "Discard"}
                        title={locale === "nb" ? "Forkast" : "Discard"}
                      >
                        ×
                      </button>
                    }
                    below={
                      <input
                        type="text"
                        value={pending.description}
                        onChange={(e) => onStageDescriptionChange(pending.tempId, e.target.value)}
                        placeholder={locale === "nb" ? "Legg til en beskrivelse..." : "Add a description..."}
                        className="customInput w-full py-1.5! text-sm"
                      />
                    }
                  />
                ))}
              </FileList>
            )}
            <AddFilesDropzone locale={locale} onPick={(file) => onStageUpload(section.key, file)} />
          </div>
        )}
      </div>
    </div>
  );
}

// Sits as one more cell in ImagePreviewGrid's own auto-fit grid, same as
// AddImageTile — a locally-previewed image that hasn't been uploaded yet.
function PendingImageTile({
  locale,
  pending,
  onDiscard,
  onDescriptionChange,
}: {
  locale: string;
  pending: PendingUploadRow;
  onDiscard: () => void;
  onDescriptionChange: (value: string) => void;
}) {
  return (
    <div className="relative w-full max-w-56 self-start justify-self-start rounded-xl border-2 border-dashed border-logoblue/50 p-3">
      <div className="aspect-square w-full overflow-hidden">
        {pending.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pending.previewUrl} alt={pending.file.name} className="h-full w-full object-contain" />
        ) : null}
      </div>
      <p className="mt-2 truncate text-center text-sm text-textColorSecond">{pending.file.name}</p>
      <input
        type="text"
        value={pending.description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        placeholder={locale === "nb" ? "Legg til en beskrivelse..." : "Add a description..."}
        className="customInput mt-2 w-full !py-1 text-xs"
      />
      <span className="absolute left-2 top-2 rounded-full bg-logoblue/10 px-2 py-0.5 text-xs font-normal text-logoblue">
        {locale === "nb" ? "Ikke lagret" : "Unsaved"}
      </span>
      <button
        type="button"
        className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-red-600 shadow hover:bg-red-50"
        aria-label={locale === "nb" ? "Forkast" : "Discard"}
        onClick={onDiscard}
      >
        ×
      </button>
    </div>
  );
}

// Picks a file and stages it (via onPick) — no upload happens here anymore;
// the actual XHR only runs during Save's upload phase (ContentSectionList).
function AddImageTile({ locale, onPick }: { locale: string; onPick: (file: File) => void }) {
  return (
    <label className="flex aspect-square w-full max-w-56 cursor-pointer flex-col items-center justify-center gap-2 self-start justify-self-start rounded-xl border-2 border-dashed border-lineSecondary p-3 text-textColorThird transition-colors hover:border-logoblue hover:bg-linePrimary/40 hover:text-logoblue">
      <span className="text-4xl font-light leading-none">+</span>
      <span className="text-sm font-medium">{locale === "nb" ? "Legg til bilde" : "Add image"}</span>
      <input
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          for (const file of takePickedFiles(e.target)) onPick(file);
        }}
      />
    </label>
  );
}

// A single already-uploaded file's description, editable inline — fully
// controlled from ContentSectionList, which stages the edit locally
// (pendingDescriptions) and only PATCHes it during Save, same deferred model
// as everything else on this page. No local state/onBlur commit here: the
// parent needs every keystroke to keep its dirty flag (and the effective
// value shown here, via `files`) correct.
function FileDescriptionInput({
  locale,
  description,
  onChange,
}: {
  locale: string;
  description: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      value={description ?? ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder={locale === "nb" ? "Legg til en beskrivelse..." : "Add a description..."}
      className="customInput w-full !py-1.5 text-sm"
    />
  );
}

function TrashGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
    </svg>
  );
}
