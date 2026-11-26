# Item page: inline "+ Add section" (ItemView + ContentSectionList)

`app/_components/Dahsboard/archive/views/ItemView.tsx`, `app/_components/Dahsboard/archive/ContentSectionList.tsx`

## On the item page

- Admins (code-path mode) get a dashed "+ Add section" box at the bottom of the item page, the same style as FolderView's "+ Add new".
- The box opens `ContentSectionPicker`. Picking a type switches the page into edit mode. There is no navigation.
- In edit mode, the read-only `ItemContentSections` is replaced by `ContentSectionList`, the same editor as the settings page:
  - All sections become editable.
  - The new section is added as pending at the bottom, and the page scrolls to it.
  - The bottom bar shows Cancel and Save.
- Save returns to the read view and quietly reloads the item.
- Cancel returns to the read view. It confirms first if there are unsaved changes.

## New `ContentSectionList` props

- `initialAddSection`: a section type to add as pending once the editor has loaded. It is created on Save, like the editor's own Add section button.
- `onCancel`: shows a Cancel button next to Save, and keeps the bar visible even when there are no changes. Save is disabled until there are changes.
- `onDone`: fires once a save has fully finished. That's immediately for a plain save, or when the upload dialog is closed after uploads. A cancelled upload leaves the editor open.
- The item settings page no longer shows the content editor (2026-11-26). It has only the Permissions, Details and Reminders tabs, like folder settings, so content is edited only on the item page.

## Edit button and footer bar

- **Edit button:** a pencil icon next to the settings gear in the item page header (admins, not while already editing). It enters edit mode without adding a section (`initialAddSection: null`).
- **Footer bar:** the Save/Cancel bar is its own container with a top divider line, at the end of `ContentSectionList`.
  - It's `position: sticky; bottom: 0` inside the content column, not fixed to the window, so it never covers the dashboard sidebar or the explorer's navigation tree.
  - The negative margins (`-mx-6 lg:-mx-10`) match the shell's content padding.
  - The buttons are right-aligned: Cancel, then Save.
  - The bar is only used on the item page now.
