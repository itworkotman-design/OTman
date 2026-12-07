# app/_components/Dahsboard/archive/FileListRow.tsx (+ fileKind.ts)

Shared look for Files sections, in both the item read view (`ItemContentSections`) and the editor (`ContentSectionCard`).

## Components

- `FileList`: a bordered, rounded list with dividers between rows.
- `FileListRow`: one row.
  - The type badge (`FileBadge`) comes first, then the file name (a link when uploaded, plain text when still unsaved), then an `actions` slot.
  - Under the name there's a muted detail line from `fileRowMeta`: the type in words, the size, and "Uploaded dd.mm.yy hh:mm by <name>". `uploadedAt`/`uploadedBy` come from the file list (`createdAt`, `uploadedByName` from `GET /api/archive/items/:id/files`). A staged, unsaved file shows only the type and size. The row needs `locale`.
  - The read view puts the description under the name. The editor passes `below`, the description input, instead.
  - `dashed` gives unsaved files a light blue tint.
- `UploadButton({ label, accept?, onPick })`: the small "Upload files" / "Upload images" button above an Images or Files section in the editor (replaced the dashed `AddFilesDropzone` box). You can click it to pick several files at once (`multiple`, read with `takePickedFiles`), or drop files onto it. Picking only stages the files; the upload runs on Save.
- `formatBytes`: the one shared copy. It now lives in `fileKind.ts` and is re-exported here.

## `fileKind(fileName, mimeType)`

- Returns the badge label (the extension, upper-cased, at most 4 characters) and a colour family: pdf, doc, sheet, slides, image, archive or other.
- Falls back to the mime type when there's no extension.
- `fileTypeName(fileName, mimeType, locale)`: the type in words ("PDF document", "Excel spreadsheet", "PNG image", otherwise "XYZ file" or "File").
- `fileRowMeta(file, locale)`: the parts of a row's detail line.
- Tested in `fileKind.test.ts`.
