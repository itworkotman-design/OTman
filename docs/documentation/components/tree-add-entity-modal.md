# app/_components/Dahsboard/archive/explorer/TreeAddEntityModal.tsx

Creates a folder or item from the explorer tree's ⋯ menu (`TreeRowMenu` / `TreeRootMenu`).

- Renders the shared `AddEntityModal` with `initialKind`, so it opens straight on the Folder or Item form.
- Target is `folderId` (a folder) or `null` (archive root, folders only).
- Uses the same endpoints as FolderView and the archive root page:
  - folder: `POST /api/archive/folders` (`parentFolderId` when not at root)
  - item: `POST /api/archive/folders/:id/items`
  - sections: `GET`/`POST /api/archive/folders/:id/sections`, or `/api/archive/sections` at root
- After a create: reloads that folder's tree listing (`loadChildren(..., { force: true })`), expands the row, and fires `notifyArchiveContentsChanged` so the open page refetches if it's that folder.

## Functions

- `TreeAddEntityModal({ folderId, treeKey, kind, locale, onClose })`: loads sections, wires the create handlers, renders `AddEntityModal`.
- `postJson(url, body)`: POSTs JSON; returns `{ ok, data }`, never throws.
- `FolderPlusIcon()` / `FilePlusIcon()`: menu icons for New folder / New item.
