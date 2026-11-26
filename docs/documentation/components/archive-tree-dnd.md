# app/_components/Dahsboard/archive/explorer/ArchiveTreeDnd.tsx (+ dragDrop.ts)

Explorer-style drag and drop in the archive tree pane. It is enabled only for archive admins, because the move endpoints require ADMIN.

## What can be dragged and dropped

- Any folder or item row in the code-path tree (Quick access or Archive) can be dragged onto a folder row to move it there.
- Shortcut rows and "Shared with me" rows are neither draggable nor drop targets.
- **Drop targets:** `canDropOn` rejects the folder itself, its own subtree, and the folder the entry is already in. The server still checks `CYCLE`, `SAME_FOLDER` and permissions on its own.

## While dragging

- Hovering any folder for `HOVER_EXPAND_MS` (650 ms) opens it, so you can keep drilling down.
- The pane auto-scrolls near its top and bottom edges (`autoScrollOnDrag`).

## Moving

- Moves use the same endpoints as `MoveEntityModal` (`moveRequest`), with `sectionId: null`, so the entry lands in the destination's Ungrouped bucket.
- Moving a top-level folder asks for confirmation first, because folders can't be moved back to the root (see `moveFolder.ts`).

## After a move

- Every cached tree listing that contained the entry (`listingKeysContaining`) is reloaded, along with the destination. The destination is expanded.
- `notifyArchiveContentsChanged` lets FolderView and the root page refetch quietly if they show one of those folders. The tree's Quick access also reloads.
- If the open page is the moved entry or inside it, the URL is rewritten to the new display code (`hrefAfterMove` + `router.replace`).
- A toast confirms the move. It offers Undo when the original parent is known and isn't the root.

## Shortcuts

- Shortcut rows can be dragged too. That moves the shortcut, never its source item, via `PATCH /api/archive/shortcuts/:id` and `moveItemShortcut` in `lib/docArchive/shortcuts.ts`.
- **Permissions:** the user needs `create` on both the folder the shortcut leaves and the folder it goes to, plus `view` on the source item.
- **Refusals:**
  - `SOURCE_FOLDER`: the destination is the source item's own folder, where the shortcut would be hidden.
  - `DUPLICATE`: the destination already has a shortcut to that item.
- The shortcut lands in the destination's Ungrouped bucket.
