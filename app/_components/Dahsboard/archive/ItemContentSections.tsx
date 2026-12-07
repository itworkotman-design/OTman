import type { ArchiveContentSectionType } from "@prisma/client";
import { ImagesSectionReadOnly } from "@/app/_components/Dahsboard/archive/ImagesSectionReadOnly";
import { ContentSectionTypeIcon } from "@/app/_components/Dahsboard/archive/ContentSectionTypeIcon";
import { TextFieldsReadOnly } from "@/app/_components/Dahsboard/archive/TextFieldsReadOnly";
import { SpreadsheetReadOnly } from "@/app/_components/Dahsboard/archive/SpreadsheetReadOnly";
import { TitleReadOnly } from "@/app/_components/Dahsboard/archive/TitleReadOnly";
import { TextReadOnly } from "@/app/_components/Dahsboard/archive/TextReadOnly";
import { YoutubeEmbedReadOnly } from "@/app/_components/Dahsboard/archive/YoutubeEmbedReadOnly";
import { getContentSectionLabel } from "@/lib/docArchive/contentSectionLabels";
import {
  FILE_ICON_BUTTON_CLASS,
  FileList,
  FileListRow,
} from "@/app/_components/Dahsboard/archive/FileListRow";

export type ArchiveContentSectionRow = {
  id: string;
  type: ArchiveContentSectionType;
  position: number;
};

export type ArchiveFileRow = {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sectionId: string | null;
  description: string | null;
  createdAt: string;
  uploadedByName: string | null;
};

function DownloadIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

// Read-only rendering of an item's content sections — extracted verbatim
// from ItemView so both it and ShortcutItemView (whose header/breadcrumb
// logic differs — see that file) share the one body that's genuinely
// identical in every entry point.
export function ItemContentSections({
  sections,
  files,
  locale,
}: {
  sections: ArchiveContentSectionRow[];
  files: ArchiveFileRow[];
  locale: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      {sections.map((section) => (
        <ContentSectionReadOnly
          key={section.id}
          section={section}
          files={files.filter((f) => f.sectionId === section.id)}
          locale={locale}
        />
      ))}
    </div>
  );
}

// One section exactly as the item page shows it. Also used by the edit
// mode's preview (ContentSectionCard) so unopened sections look unchanged.
// `files` is already filtered to this section. `pendingUploads` (edit-mode
// preview only) are staged, not-yet-uploaded files, shown after the real
// ones — images from their local preview URL, files without a link.
// `section.id` is null for a new section that hasn't been saved yet; only
// Files/Images previews are drawn from here then (the other types draw
// their own staged preview — see their panels' `previewing`).
export function ContentSectionReadOnly({
  section,
  files: sectionFiles,
  pendingUploads = [],
  locale,
}: {
  section: { id: string | null; type: ArchiveContentSectionType };
  files: ArchiveFileRow[];
  pendingUploads?: { tempId: string; file: File; previewUrl?: string; description: string }[];
  locale: string;
}) {
  const sectionId = section.id;
  if (sectionId === null && section.type !== "FILES" && section.type !== "IMAGES") return null;
  const label = getContentSectionLabel(section.type, locale);
  return (
    <div>
      {section.type === "FILES" && (
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-logoblue">
          <ContentSectionTypeIcon
            type={section.type}
            className="h-5 w-5 shrink-0"
          />
          {label.name}
        </h2>
      )}

      {sectionId !== null && section.type === "TITLE" ? (
        <TitleReadOnly sectionId={sectionId} locale={locale} />
      ) : sectionId !== null && section.type === "TEXT" ? (
        <TextReadOnly sectionId={sectionId} locale={locale} />
      ) : sectionId !== null && section.type === "TEXT_FIELDS" ? (
        <TextFieldsReadOnly sectionId={sectionId} locale={locale} />
      ) : sectionId !== null && section.type === "SPREADSHEET" ? (
        <SpreadsheetReadOnly sectionId={sectionId} locale={locale} />
      ) : sectionId !== null && section.type === "YOUTUBE" ? (
        <YoutubeEmbedReadOnly sectionId={sectionId} locale={locale} />
      ) : section.type === "IMAGES" ? (
        <ImagesSectionReadOnly
          images={[
            ...sectionFiles.map((f) => ({
              id: f.id,
              src: `/api/archive/files/${f.id}/download`,
              alt: f.originalFileName,
              description: f.description,
            })),
            ...pendingUploads
              .filter((u) => u.previewUrl)
              .map((u) => ({ id: u.tempId, src: u.previewUrl!, alt: u.file.name, description: u.description || null })),
          ]}
          locale={locale}
        />
      ) : sectionFiles.length === 0 && pendingUploads.length === 0 ? (
        <p className="py-4 text-sm text-textColorThird">
          {locale === "nb" ? "Ingen filer" : "No files"}
        </p>
      ) : (
        <FileList>
          {sectionFiles.map((file) => (
            <FileListRow
              key={file.id}
              fileName={file.originalFileName}
              mimeType={file.mimeType}
              sizeBytes={file.sizeBytes}
              uploadedAt={file.createdAt}
              uploadedBy={file.uploadedByName}
              locale={locale}
              href={`/api/archive/files/${file.id}/download`}
              description={file.description}
              actions={
                <a
                  href={`/api/archive/files/${file.id}/download?download=1`}
                  download
                  className={`${FILE_ICON_BUTTON_CLASS} text-logoblue hover:bg-logoblue/10`}
                  aria-label={locale === "nb" ? "Last ned" : "Download"}
                  title={locale === "nb" ? "Last ned" : "Download"}
                >
                  <DownloadIcon />
                </a>
              }
            />
          ))}
          {pendingUploads.map((upload) => (
            <FileListRow
              key={upload.tempId}
              fileName={upload.file.name}
              mimeType={upload.file.type}
              sizeBytes={upload.file.size}
              locale={locale}
              description={upload.description || null}
            />
          ))}
        </FileList>
      )}
    </div>
  );
}
