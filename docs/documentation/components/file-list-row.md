# app/_components/Dahsboard/archive/FileListRow.tsx (+ fileKind.ts)

Shared look for Files sections, in both the item read view (`ItemContentSections`) and the editor (`ContentSectionCard`).

## Components

- `FileList`: a bordered, rounded list with dividers between rows.
- `FileListRow`: one row.
  - The type badge (`FileBadge`) comes first, then the file name (a link when uploaded, plain text when still unsaved), then the size and an `actions` slot.
  - The read view puts the description under the name. The editor passes `below`, the description input, instead.
  - `dashed` gives unsaved files a light blue tint.
- `AddFilesDropzone`: the editor's dashed "+ Add files" box. You can click it to pick several files at once (`multiple`, read with `takePickedFiles`), or drop files onto it.
- `formatBytes`: the one shared copy. It used to be duplicated in two files.

## `fileKind(fileName, mimeType)`

- Returns the badge label (the extension, upper-cased, at most 4 characters) and a colour family: pdf, doc, sheet, slides, image, archive or other.
- Falls back to the mime type when there's no extension.
- Tested in `fileKind.test.ts`.
