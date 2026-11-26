// Pure rules for Explorer-style drag & drop in the archive tree pane. The
// server re-validates everything (moveFolder.ts rejects cycles and
// same-folder moves); these only decide what the UI offers as a drop target.
import { ROOT_FOLDER_KEY } from "./location";

export type DraggedEntry = {
  // "shortcut" = a shortcut row (id is the shortcut's own id, not its item's).
  kind: "folder" | "item" | "shortcut";
  id: string;
  name: string;
  // Tree node key of the dragged row ("archive/f1/f2", "archive/f1/item-i1").
  treeKey: string;
  // Folder it currently lives in (ROOT_FOLDER_KEY for a top-level folder),
  // or null if the tree can't tell (a top-level Quick access entry).
  parentFolderId: string | null;
};

export type DropTarget = { folderId: string; treeKey: string };

// Hovering a collapsed folder this long while dragging opens it, so you can
// keep drilling down, like Explorer.
export const HOVER_EXPAND_MS = 650;

export const DRAG_MIME = "application/x-otman-archive-entry";

// Tree keys are "<root>/<folderId>/<folderId>/..." with items as a final
// "item-<id>" segment — the segment before the last one is the parent.
export function parentFolderKeyFromTreeKey(treeKey: string): string | null {
  const segments = treeKey.split("/");
  if (segments.length < 2) return null;
  if (segments.length === 2) return segments[0] === "archive" ? ROOT_FOLDER_KEY : null;
  return segments[segments.length - 2];
}

export function canDropOn(dragged: DraggedEntry, target: DropTarget): boolean {
  if (dragged.kind === "folder") {
    if (target.folderId === dragged.id) return false;
    if (target.treeKey.startsWith(`${dragged.treeKey}/`)) return false;
  }
  if (dragged.parentFolderId && target.folderId === dragged.parentFolderId) return false;
  return true;
}

// Same endpoints/bodies as MoveEntityModal; sectionId null = lands in the
// destination's "Ungrouped" bucket.
export function moveRequest(kind: DraggedEntry["kind"], id: string, targetFolderId: string) {
  if (kind === "shortcut") return { url: `/api/archive/shortcuts/${id}`, body: { folderId: targetFolderId } };
  return kind === "item"
    ? { url: `/api/archive/items/${id}/folder`, body: { folderId: targetFolderId, sectionId: null } }
    : { url: `/api/archive/folders/${id}/parent`, body: { parentFolderId: targetFolderId, sectionId: null } };
}

// Cached tree listings (folderId | ROOT_FOLDER_KEY) that currently show the
// moved entry — the ones to reload after a move, wherever it was dragged from.
export function listingKeysContaining(
  children: Record<string, { folders: { id: string }[]; items: { id: string }[] }>,
  kind: DraggedEntry["kind"],
  id: string,
): string[] {
  return Object.entries(children)
    .filter(([, entry]) => (kind === "folder" ? entry.folders : entry.items).some((row) => row.id === id))
    .map(([key]) => key);
}

// Display codes (and so URLs) change when something moves. If the open page
// is the moved entry or lives inside it, returns the same page under its new
// URL; otherwise null.
export function hrefAfterMove(pathname: string, oldHref: string, newHref: string): string | null {
  if (pathname === oldHref) return newHref;
  if (pathname.startsWith(`${oldHref}/`)) return newHref + pathname.slice(oldHref.length);
  return null;
}

// A row dragged from the main list (FolderView / archive root page) into the
// tree, described the way the tree describes its own rows. `folderId` is the
// folder the list shows (null = archive root); `pathFolderIds` its visible
// path from the root (incl. itself) — when known, the tree key matches the
// tree's own ("archive/f1/f2/f3"), so dropping a folder into its own
// subtree is blocked client-side too. Otherwise the server still refuses it.
export function mainListDragEntry({
  kind,
  id,
  name,
  isShortcut,
  folderId,
  pathFolderIds,
}: {
  kind: "folder" | "item";
  id: string;
  name: string;
  isShortcut: boolean;
  folderId: string | null;
  pathFolderIds: string[];
}): DraggedEntry {
  const leaf = kind === "folder" ? id : `item-${id}`;
  const parentKnown = folderId === null || pathFolderIds.at(-1) === folderId;
  const treeKey = parentKnown ? ["archive", ...pathFolderIds, leaf].join("/") : `main/${leaf}`;
  return {
    kind: kind === "item" && isShortcut ? "shortcut" : kind,
    id,
    name,
    treeKey,
    parentFolderId: folderId ?? ROOT_FOLDER_KEY,
  };
}

// A folder row in the main list as a drop target, keyed like the tree keys
// it (see mainListDragEntry) so own-subtree drops are refused.
export function mainListDropTarget({
  id,
  folderId,
  pathFolderIds,
}: {
  id: string;
  folderId: string | null;
  pathFolderIds: string[];
}): DropTarget {
  const { treeKey } = mainListDragEntry({ kind: "folder", id, name: "", isShortcut: false, folderId, pathFolderIds });
  return { folderId: id, treeKey };
}
