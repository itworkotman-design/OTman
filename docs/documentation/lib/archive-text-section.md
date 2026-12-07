# Archive "Text" content section

Added 2026-12-07. One large text area with font formatting (bold, italic, underline, color, font size, alignment, lists, links). A heading is just bigger or bolder text, so there's no separate Title section.

The "Add section" picker no longer offers **Title** (`TITLE`) or **Text fields** (`TEXT_FIELDS`). Both stay in the `ArchiveContentSectionType` enum, and existing sections of those types still show and can still be edited, so older items lose nothing. The create route (`POST /api/archive/items/[itemId]/content-sections`) refuses them for new sections.

Migration `20261207160000_archive_text_section` adds the `TEXT` enum value and the `ArchiveItemText` table.

## Layout is kept exactly as typed

- Enter starts a new line directly below (each line is its own `<p>`, with no gap between paragraphs). Shift+Enter is a soft break (`<br>`). A blank line is an empty `<p></p>`.
- The editor and the saved view share the `.archive-text-body` CSS in `app/globals.css`: paragraph margins are removed and `white-space: pre-wrap` keeps repeated spaces.
- `showBlankLines` puts a `<br>` in empty paragraphs when the text is displayed, so blank lines keep their height. What's stored is never changed.
- `RichTextEditorField`'s `preserveLayout` prop:
  - reads saved HTML with `preserveWhitespace`, so spaces survive a reload;
  - pastes plain text one paragraph per line, keeping blank lines (ProseMirror's default merges them);
  - makes the box tall.

## Files

- `lib/docArchive/contentSectionTypes.ts`: `ADDABLE_CONTENT_SECTION_TYPES` (picker order: Text, Images, Files, Spreadsheet, YouTube) and `isAddableContentSectionType(type)`, used by both the picker and the create route.
- `lib/docArchive/textSectionHtml.ts`: `showBlankLines(html)`, `splitPastedTextLines(text)` and `isTextSectionEmpty(html)`.
- `lib/docArchive/texts.ts`: `getOrCreateText(companyId, tenantId, itemId, sectionId)` creates the row on first read, the same way as `titles.ts`. `updateText(...)` sanitizes the HTML with `sanitizeBlogHtml` and stores it. It's capped at `MAX_TEXT_LENGTH` (100,000 characters).
- `app/api/archive/content-sections/[sectionId]/text/route.ts`:
  - `GET` returns `{ ok, text }`.
  - `PATCH { text }` requires archive admin.
- `app/_components/Dahsboard/archive/TextPanel.tsx`: the editor. It uses deferred save, like `TitlePanel`, and its handle has the same shape. `ContentSectionList` keeps Title and Text handles in one registry (`titleHandles`).
- `app/_components/Dahsboard/archive/TextReadOnly.tsx`:
  - `TextReadOnly` is the item page view.
  - `TextView` is the display alone, also used by `TextPanel` in preview.
- Search (`searchArchiveContent.ts`) matches Text bodies as `kind: "text"`, shown as about 60 characters on each side of the match.
- `getOrCreateDefaultSections` (only for legacy items with orphaned files) now seeds Images, Files and Text instead of Text fields.
