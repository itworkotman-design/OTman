# app/_components/Dahsboard/archive/explorer/ArchiveTreePane.tsx

The navigation pane (folder tree) of the archive explorer.

- **Top:** a compact `ArchiveSearchBar`, scoped to the current folder (`location.folderId`) or the whole archive. Its dropdown is wider than the pane. Enter opens the search results page (see `archive-search.md`).
- **Roots:**
  - **Quick access:** pinned folders and items from `/api/archive/pinned-folders` and `/pinned-items`. Reloads on `ARCHIVE_PINS_CHANGED_EVENT` and on refresh.
  - **Archive:** root folders, then folders and items, one level loaded per expand. Its row has a ⋯ menu (`TreeRootMenu`) with "New folder" for admins; folder rows offer "New folder" / "New item" (see `tree-row-menu.md`).
  - **Shared with me:** `/api/archive/shared-with-me`, loaded on first expand. Links stay id-based (`/shared/folder|item/:id`), the same as FolderView's `sharedId` mode.
  - **People** and **Recoverable:** links, shown to archive admins only (People: `archive-people-page.md`).
- Node keys are the chain of folder ids under a root (`archive/f1/f2`), so the same folder can be expanded separately under each root. It auto-expands `location.expandFolderIds` under `archive`.
- The expand arrow uses `entryCount > 0` until a folder is loaded, then uses the real children.
- Highlights the node whose href matches the current path (a settings page highlights its entity) and scrolls it into view.
- Shortcut rows open `/dashboard/archive/shortcut/:id`.
- **Keyboard:** ↑/↓/Home/End move focus. → expands, or moves to the first child. ← collapses, or moves to the parent.
