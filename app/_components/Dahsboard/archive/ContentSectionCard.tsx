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
import { TextPanel } from "@/app/_components/Dahsboard/archive/TextPanel";
import { YoutubeEmbedPanel, type YoutubeEmbedPanelHandle } from "@/app/_components/Dahsboard/archive/YoutubeEmbedPanel";
import { getContentSectionLabel } from "@/lib/docArchive/contentSectionLabels";
import { takePickedFiles } from "@/app/_components/Dahsboard/archive/takePickedFiles";
import { AddFilesDropzone, FILE_ICON_BUTTON_CLASS, FileList, FileListRow } from "@/app/_components/Dahsboard/archive/FileListRow";
import { ContentSectionReadOnly } from "@/app/_components/Dahsboard/archive/ItemContentSections";
import type { SectionDisplayMode } from "@/app/_components/Dahsboard/archive/sectionEditMode";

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
  // "readonly"/"preview" → the section shows as on the item page, under a
  // small bar with a drag handle and a pencil (onEdit); "editor" → the full
  // editor card with a Close button (onClose). See sectionEditMode.ts.
  mode: SectionDisplayMode;
  // Has staged changes (or is new) — keeps the "Unsaved" chip in preview.
  unsaved: boolean;
  onEdit: (key: string) => void;
  onClose: (key: string) => void;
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
  // Also used by TEXT sections — TextPanelHandle has the exact same shape
  // (flushPendingChanges + hasContent), so both share one registry in
  // ContentSectionList.
  titleHandleRef?: (sectionKey: string, handle: TitlePanelHandle | null) => void;
  onTitleDirtyChange?: (sectionKey: string, dirty: boolean) => void;
  youtubeEmbedHandleRef?: (sectionKey: string, handle: YoutubeEmbedPanelHandle | null) => void;
  onYoutubeEmbedDirtyChange?: (sectionKey: string, dirty: boolean) => void;
};

export function ContentSectionCard({
  section,
  mode,
  unsaved,
  onEdit,
  onClose,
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

  const editing = mode === "editor";
  const previewing = mode === "preview";
  const editLabel = locale === "nb" ? `Rediger ${label.name.toLowerCase()}` : `Edit ${label.name.toLowerCase()}`;
  const unsavedChip = (
    <span className="rounded-full bg-logoblue/10 px-2 py-0.5 text-xs font-normal text-logoblue">
      {locale === "nb" ? "Ikke lagret" : "Unsaved"}
    </span>
  );

  // One element tree for all three modes — the header slot swaps, but the
  // body (and the panel inside it) stays at the same position, so closing a
  // section never remounts its panel and never loses what it has staged.
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group/section relative ${
        editing
          ? "customContainer p-0!"
          : "rounded-xl outline-1 outline-offset-4 outline-transparent transition-[outline-color] hover:outline-dashed hover:outline-lineSecondary focus-within:outline-dashed focus-within:outline-lineSecondary"
      } ${isDragging ? "opacity-50" : ""}`}
    >
      {!editing ? (
        // Move + edit controls at the section's top-right. With a mouse on a
        // wide screen they float just ABOVE that corner, in the gap between
        // sections (ContentSectionList's gap-8 leaves room for them), rather
        // than over the content — e.g. the spreadsheet's Export button,
        // also top-right, stays clickable — and only show while the section
        // is hovered or a control has keyboard focus. Touch screens can't
        // hover, so there (and on narrow screens) they stay visible in a
        // bar above the section instead.
        <>
        <div
          className={
            "mb-1.5 flex items-center justify-end gap-1.5 transition-opacity " +
            "lg:pointer-fine:absolute lg:pointer-fine:bottom-full lg:pointer-fine:right-0 lg:pointer-fine:z-10 lg:pointer-fine:mb-0 lg:pointer-fine:pb-1 lg:pointer-fine:gap-1 " +
            "lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover/section:opacity-100 lg:pointer-fine:focus-within:opacity-100"
          }
        >
          {unsaved && <span className="lg:pointer-fine:hidden">{unsavedChip}</span>}
          <button
            type="button"
            aria-label={locale === "nb" ? "Dra for å endre rekkefølge" : "Drag to reorder"}
            title={locale === "nb" ? "Dra for å endre rekkefølge" : "Drag to reorder"}
            className="grid h-8 w-8 cursor-grab touch-none place-items-center rounded-full text-textColorSecond hover:bg-black/5 lg:pointer-fine:h-7 lg:pointer-fine:w-7"
            {...attributes}
            {...listeners}
          >
            ⠿
          </button>
          <button
            type="button"
            onClick={() => onEdit(section.key)}
            aria-label={editLabel}
            title={editLabel}
            className="grid h-8 w-8 place-items-center rounded-full border border-lineSecondary bg-white text-logoblue shadow-sm transition-colors hover:bg-logoblue hover:text-white lg:pointer-fine:h-7 lg:pointer-fine:w-7"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3z" />
              <path d="m13.5 7.5 3 3" />
            </svg>
          </button>
        </div>
        {/* Unsaved marker for the hover layout, where the chip above is
            hidden: a dot in the controls' top-right spot, giving way to
            them on hover. */}
        {unsaved && (
          <span
            title={locale === "nb" ? "Ikke lagret" : "Unsaved"}
            aria-label={locale === "nb" ? "Ikke lagret" : "Unsaved"}
            className="absolute bottom-full right-2.5 mb-3 hidden h-2 w-2 rounded-full bg-logoblue transition-opacity lg:pointer-fine:block lg:pointer-fine:group-hover/section:opacity-0 lg:pointer-fine:group-focus-within/section:opacity-0"
          />
        )}
        </>
      ) : (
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
          {unsaved && unsavedChip}
        </div>

        {/* Formatting toolbar slot, right of the section name — the Title
            and Text editors render their toolbar here (RichTextEditorField's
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
          {/* Back to the item-page look; staged edits are kept (and Save
              still saves them). */}
          <button
            type="button"
            className="customButtonEnabled px-3! py-1! text-xs"
            onClick={() => {
              setConfirmingDelete(false);
              onClose(section.key);
            }}
            title={locale === "nb" ? "Se hvordan den ser ut (endringer beholdes til du lagrer)" : "See how it looks (changes are kept until you save)"}
          >
            {locale === "nb" ? "Lukk" : "Close"}
          </button>
        </div>
      </div>
      )}

      <div className={editing ? "px-3 py-2.5" : ""}>
        {mode === "readonly" ? (
          <ContentSectionReadOnly section={section} files={files} locale={locale} />
        ) : previewing && (section.type === "FILES" || section.type === "IMAGES") ? (
          <ContentSectionReadOnly section={section} files={files} pendingUploads={pendingUploads} locale={locale} />
        ) : section.type === "TITLE" ? (
          <TitlePanel
            ref={(handle) => titleHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            toolbarTarget={toolbarSlot}
            previewing={previewing}
            onDirtyChange={(dirty) => onTitleDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "TEXT" ? (
          <TextPanel
            ref={(handle) => titleHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            toolbarTarget={toolbarSlot}
            previewing={previewing}
            onDirtyChange={(dirty) => onTitleDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "TEXT_FIELDS" ? (
          <TextFieldsPanel
            ref={(handle) => textFieldsHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            previewing={previewing}
            onDirtyChange={(dirty) => onTextFieldsDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "SPREADSHEET" ? (
          <SpreadsheetPanel
            ref={(handle) => spreadsheetHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            previewing={previewing}
            onDirtyChange={(dirty) => onSpreadsheetDirtyChange?.(section.key, dirty)}
          />
        ) : section.type === "YOUTUBE" ? (
          <YoutubeEmbedPanel
            ref={(handle) => youtubeEmbedHandleRef?.(section.key, handle)}
            sectionId={section.id}
            locale={locale}
            previewing={previewing}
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
