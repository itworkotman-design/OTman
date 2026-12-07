# Item page: always-editable content for admins (ItemView + ContentSectionList)

`app/_components/Dahsboard/archive/views/ItemView.tsx`, `app/_components/Dahsboard/archive/ContentSectionList.tsx`, `app/_components/Dahsboard/archive/ContentSectionCard.tsx`

## On the item page

- **Admins** (archive `ADMIN` level, code-path mode) always get `ContentSectionList`. There is no edit-mode button any more (removed 2026-12-07).
  - Sections look exactly as they do for everyone else.
  - Hovering a section shows its drag handle (move) and pencil (edit) at its top-right.
- **Everyone else**, and admins who reached the item via "Shared with me", get the read-only `ItemContentSections`.

### Section modes

Each section is in one of three modes (`sectionEditMode.ts`, tested):

- **readonly**: saved and never opened. It shows exactly as on the item page (`ContentSectionReadOnly`), and no editor panel is mounted.
- **editor**: opened with its pencil, or just added. This is the full card with drag handle, ↑/↓, Delete and **Close**.
- **preview**: opened and then closed, or a new section that isn't open. The panel stays mounted, so staged edits survive, but it draws the item-page look from its staged state.

### Move/edit controls on non-editor sections

- **Mouse on a wide screen** (`lg:pointer-fine:`):
  - The controls sit at the section's top-right, floating just above that corner in the gap between sections, not over the content. That keeps the spreadsheet's Export button (also top-right) clickable. `ContentSectionList` uses `gap-8` to leave room for them.
  - They only appear while the section is hovered or a control has keyboard focus (`group/section`).
  - The gap to the section is padding (`pb-1`), not margin, so moving the mouse onto the controls never loses hover.
  - A small blue dot in the same top-right spot marks an unsaved section when not hovered.
- **Touch screens and narrow screens**: touch screens can't hover, so there (and below `lg`) the controls stay visible in a bar above the section's top-right, with the "Unsaved" chip.
- A dashed outline shows the section's edges on hover.

### Images and Files section editors

- A small upload button sits above the section's content: "Upload images" or "Upload files".
  - It is the shared `UploadButton` in `FileListRow.tsx`. Click it to pick several files at once, or drop files onto it.
  - It replaced the big square "+ Add image" tile and the dashed "+ Add files" box (`AddFilesDropzone`, removed).
- Files: the list sits under the button. Saved files come first, then staged (unsaved) ones in the order they were added.
- Images show as fixed-size square tiles (`ImagePreviewGrid`'s `tiles` prop) in a left-aligned, wrapping row. Saved images come first, then staged (unsaved) ones, so each newly added image lines up after the others.
- The old auto-fit grid stretched its columns, which put a second image in the middle of the row.

### Adding and removing sections

- The dashed "+ Add section" box at the bottom of the list opens `ContentSectionPicker`.
- Adding a section opens only the new one. Every other open section closes into its preview (`openNewSection`).
- Adding a section, and Save, both remove new, never-saved sections that are still empty (`emptySections.ts`, tested). Saved sections are never removed this way.

### Saving and cancelling

- The sticky Save/Cancel bar at the bottom only shows while something is unsaved (`dirty`).
  - **Save** flushes the panels that are mounted. Once it has fully landed, every section closes back to its normal look (`closeAllAfterSave`), and `onDone` quietly reloads the item header.
  - **Cancel** confirms, then `ItemView` remounts `ContentSectionList` (a key bump), which throws away everything staged.
- The "Unsaved" chip or dot (`isSectionUnsaved`) covers: a new section, a dirty panel, staged uploads, staged description edits, and staged file deletes.

## `ContentSectionList` props

- `onCancel`: shows a Cancel button next to Save while there are unsaved changes.
- `onDone`: fires once a save has fully finished.
  - It fires immediately for a plain save, or when uploads ran and all succeeded.
  - If an upload failed, it waits until the upload dialog is closed.
- `initialAddSection` was removed along with the edit-mode button.

## Footer bar

- `position: sticky; bottom: 0` inside the content column, with negative margins (`-mx-6 lg:-mx-10`) that match the shell's padding.
- The buttons are right-aligned: Cancel, then Save.
