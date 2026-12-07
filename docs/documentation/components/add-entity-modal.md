# app/_components/Dahsboard/archive/AddEntityModal.tsx

Admin-only "Add new" dialog for archive folders and items. Used by FolderView, the archive root page and the explorer tree's ⋯ menu (`TreeAddEntityModal`).

- Name, description and section up front; tags, status, owner and access under "Advanced settings".
- Without `onCreateItem` (archive root) it only creates folders.
- `initialKind` ("folder" | "item") skips the Folder/Item picker and opens on that form. The Back link still returns to the picker when items are allowed.
- After the create call it runs best-effort setup steps (`newEntitySetup.ts`) and reports failed steps once closed.

## Functions

- `AddEntityModal(props)`: the dialog.
- `tr(locale, en, nb)`: picks the English or Norwegian string.
