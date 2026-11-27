# Item page: inline "+ Add section" (ItemView + ContentSectionList)

`app/_components/Dahsboard/archive/views/ItemView.tsx`, `app/_components/Dahsboard/archive/ContentSectionList.tsx`

## On the item page

- Admins (code-path mode) get a dashed "+ Add section" box at the bottom of the item page, the same style as FolderView's "+ Add new".
- The box opens `ContentSectionPicker`. Picking a type switches the page into edit mode. There is no navigation.
- In edit mode, the read-only `ItemContentSections` is replaced by `ContentSectionList`, the same editor as the settings page:
  - Each section is in one of three modes (`sectionEditMode.ts`, tested):
    - **readonly**: saved and never opened. It shows exactly as on the item page (`ContentSectionReadOnly`, extracted from `ItemContentSections`), and no editor panel is mounted.
    - **editor**: opened with its pencil, or just added. This is the full card with drag handle, ↑/↓, Delete and **Close**.
    - **preview**: opened and then closed, or a new section that isn't open. The panel stays mounted, so staged edits survive, but it draws the item-page look from its staged state.
  - Above every non-editor section there is a small bar: an "Unsaved" chip (when staged), a drag handle (`touch-none` for phones) and the pencil. The bar sits above the content, not over it. A dashed outline shows the section's edges on hover.
  - Adding a section opens only the new one; every other open section closes into its preview (`openNewSection`).
  - Adding a section, and Save, both remove new, never-saved sections that are still empty (`emptySections.ts`, tested; `findEmptyNewSectionKeys` in `ContentSectionList`). They go through `handleDeleteSection`, so their dirty flags and handles go too.
    - Save used to drop only empty Files/Images sections and kept empty Title/Text fields/Spreadsheet ones as "containers". Now every type is dropped.
    - "Empty" is asked through each panel handle's `hasContent()`: Title text, a non-empty text field, any filled spreadsheet cell, or a YouTube link/title.
    - A Files/Images section counts as non-empty when it has staged uploads.
    - Saved sections are never removed this way.
  - `ContentSectionCard` keeps one element tree for all modes: the header slot swaps, but the body (and the panel in it) stays at the same position. That way Close never remounts a panel and never loses what it has staged.
  - Each read-only renderer is split into a loader plus a pure view, which the panels draw when `previewing`:
    - `TitleView`, `TextFieldsView`, `SpreadsheetView` and `YoutubeEmbedView`.
    - `TextFieldsPanel`'s preview applies staged edits, including a field still open in its editor, and leaves out completely empty new fields, which matches what Save would store.
    - Files/Images previews come from `ContentSectionReadOnly` with `pendingUploads`: staged images use their local preview URL, and staged files are listed without a link.
  - The "Unsaved" chip (`isSectionUnsaved` in `ContentSectionList`) covers: a new section, a dirty panel, staged uploads, staged description edits, and staged file deletes (`fileDeleteSectionIds`).
  - Save only flushes panels that are mounted. Readonly sections have no panel, so they have nothing to save.
  - The bottom bar shows Cancel and Save.
- Save returns to the read view and quietly reloads the item.
- Cancel returns to the read view. It confirms first if there are unsaved changes.

## New `ContentSectionList` props

- `initialAddSection`: a section type to add as pending once the editor has loaded. It is created on Save, like the editor's own Add section button.
- `onCancel`: shows a Cancel button next to Save, and keeps the bar visible even when there are no changes. Save is disabled until there are changes.
- `onDone`: fires once a save has fully finished, which returns the item page to its normal view.
  - It fires immediately for a plain save, and also when uploads ran and all succeeded. The upload dialog closes by itself then (`runUploadPhase` returns a `failed` count).
  - If any upload failed, the dialog stays open so you can see which, and `onDone` waits until it's closed.
  - A cancelled upload, or a save error, leaves the editor open.
- The item settings page no longer shows the content editor (2026-11-26). It has only the Permissions, Details and Reminders tabs, like folder settings, so content is edited only on the item page.

## Edit button and footer bar

- **Edit button:** a pencil icon next to the settings gear in the item page header (admins, not while already editing). It enters edit mode without adding a section (`initialAddSection: null`).
- **Footer bar:** the Save/Cancel bar is its own container with a top divider line, at the end of `ContentSectionList`.
  - It's `position: sticky; bottom: 0` inside the content column, not fixed to the window, so it never covers the dashboard sidebar or the explorer's navigation tree.
  - The negative margins (`-mx-6 lg:-mx-10`) match the shell's content padding.
  - The buttons are right-aligned: Cancel, then Save.
  - The bar is only used on the item page now.
