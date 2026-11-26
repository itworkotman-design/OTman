# app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext.tsx

Shared state for the archive explorer shell.

- `ArchiveExplorerProvider` holds:
  - the published location (`{ pathname, location }`)
  - the tree's per-folder children cache (`children[folderId | ROOT_FOLDER_KEY]`, active entries only)
  - expanded tree node keys (default: `quick`, `archive`)
  - `refreshVersion`
- `loadChildren(key, { force })`: fetches `/api/archive/folders` (root) or `/folders/:id/children` plus `/folders/:id/items`. It skips the fetch if the key is already loaded or loading.
- `seedChildren(key, folders, items)`: lets a view push a listing it already has. `FolderView` and the root page do this, so the tree stays in sync after create/rename/move without extra requests.
- `nameForCode(code)`: looks up a display code among cached entries. The fallback address bar uses it to show real names.
- `useArchiveLocation(location | null)`: views publish exactly where they are. `FolderView`, `ItemView` and `ShortcutItemView` call it, and it clears again on unmount. It is a no-op outside the shell.
- `useSeedArchiveTree()`: returns `seedChildren`, or null outside the shell.
- `notifyArchivePinsChanged({ kind, id, pinned })` / `ARCHIVE_PINS_CHANGED_EVENT`: a `CustomEvent` fired by `PillActions` after a pin toggle.
- `useArchivePinChanges(handler)`: subscribes to pin toggles. On a pin, `FolderView` and the root page flip the matching row's star with `applyPinChange` (in `explorer/pins.ts`) instead of reloading the listing. The tree's Quick access re-fetches in the background (it replaced the root page's old pinned section).
