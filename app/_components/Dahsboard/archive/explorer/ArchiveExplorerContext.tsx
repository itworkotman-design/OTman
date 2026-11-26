"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { ArchiveFolderSummary, ArchiveItemSummary } from "@/app/_components/Dahsboard/archive/types";
import type { ArchiveLocation } from "./location";
import { applyPinChange, type ArchivePinChange } from "./pins";
import type { DraggedEntry } from "./dragDrop";

export { ROOT_FOLDER_KEY } from "./location";
import { ROOT_FOLDER_KEY } from "./location";

// Window event fired after something changes a pin (see PillActions), so the
// tree's Quick access node can reload without being wired into every row.
export const ARCHIVE_PINS_CHANGED_EVENT = "archive:pins-changed";

export function notifyArchivePinsChanged(change: ArchivePinChange) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ArchivePinChange>(ARCHIVE_PINS_CHANGED_EVENT, { detail: change }));
  }
}

// Subscribe to pin toggles from anywhere (row actions, pinned section) —
// listings patch their own star in place with applyPinChange rather than
// refetching everything.
export function useArchivePinChanges(onChange: (change: ArchivePinChange) => void) {
  const handlerRef = useRef(onChange);
  useEffect(() => {
    handlerRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    function listener(event: Event) {
      const detail = (event as CustomEvent<ArchivePinChange>).detail;
      if (detail) handlerRef.current(detail);
    }
    window.addEventListener(ARCHIVE_PINS_CHANGED_EVENT, listener);
    return () => window.removeEventListener(ARCHIVE_PINS_CHANGED_EVENT, listener);
  }, []);
}

// Window event fired after the tree moves something (drag & drop), naming
// the listings whose contents changed (folder ids / ROOT_FOLDER_KEY), so the
// open page can quietly refetch if it is one of them.
export const ARCHIVE_CONTENTS_CHANGED_EVENT = "archive:contents-changed";

export function notifyArchiveContentsChanged(folderKeys: string[]) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<string[]>(ARCHIVE_CONTENTS_CHANGED_EVENT, { detail: folderKeys }));
  }
}

export function useArchiveContentsChanged(onChange: (folderKeys: string[]) => void) {
  const handlerRef = useRef(onChange);
  useEffect(() => {
    handlerRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    function listener(event: Event) {
      const detail = (event as CustomEvent<string[]>).detail;
      if (Array.isArray(detail)) handlerRef.current(detail);
    }
    window.addEventListener(ARCHIVE_CONTENTS_CHANGED_EVENT, listener);
    return () => window.removeEventListener(ARCHIVE_CONTENTS_CHANGED_EVENT, listener);
  }, []);
}

export type FolderChildren = {
  status: "loading" | "loaded" | "error";
  folders: ArchiveFolderSummary[];
  items: ArchiveItemSummary[];
};

type PublishedLocation = { pathname: string; location: ArchiveLocation };

type ArchiveExplorerContextValue = {
  published: PublishedLocation | null;
  publishLocation: (pathname: string, location: ArchiveLocation | null) => void;

  children: Record<string, FolderChildren>;
  loadChildren: (folderKey: string, options?: { force?: boolean }) => Promise<FolderChildren | null>;
  reloadLoadedChildren: () => string[];

  // The folder/item currently being dragged — from the tree OR from the main
  // list — so the tree's drop targets can react to drags that start anywhere.
  dragged: DraggedEntry | null;
  setDragged: (entry: DraggedEntry | null) => void;
  seedChildren: (folderKey: string, folders: ArchiveFolderSummary[], items: ArchiveItemSummary[]) => void;
  nameForCode: (code: string) => string | null;

  expanded: ReadonlySet<string>;
  setExpanded: (key: string, open: boolean) => void;
  expandKeys: (keys: string[]) => void;

  // Bumped by the toolbar's Refresh — tree roots reload and the page
  // content remounts (every archive view fetches on mount).
  refreshVersion: number;
  refreshAll: () => void;
};

const ArchiveExplorerContext = createContext<ArchiveExplorerContextValue | null>(null);

// Active entries only — matches what FolderView and the root page list.
function activeOnly<T extends { status: string }>(entries: T[]): T[] {
  return entries.filter((entry) => entry.status === "active");
}

async function fetchJson(url: string) {
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error(data?.reason || "Request failed");
  return data;
}

export function ArchiveExplorerProvider({ children: content }: { children: ReactNode }) {
  const [published, setPublished] = useState<PublishedLocation | null>(null);
  const [children, setChildren] = useState<Record<string, FolderChildren>>({});
  const [expanded, setExpandedState] = useState<ReadonlySet<string>>(() => new Set(["quick", "archive"]));
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [dragged, setDragged] = useState<DraggedEntry | null>(null);

  // Mirrors `children` for loadChildren's "already loaded/loading" check
  // without making loadChildren's identity change on every cache update.
  const childrenRef = useRef(children);
  useEffect(() => {
    childrenRef.current = children;
  }, [children]);

  const publishLocation = useCallback((pathname: string, location: ArchiveLocation | null) => {
    setPublished((prev) => {
      if (location) return { pathname, location };
      return prev?.pathname === pathname ? null : prev;
    });
  }, []);

  const seedChildren = useCallback((folderKey: string, folders: ArchiveFolderSummary[], items: ArchiveItemSummary[]) => {
    setChildren((prev) => ({
      ...prev,
      [folderKey]: { status: "loaded", folders: activeOnly(folders), items: activeOnly(items) },
    }));
  }, []);

  // Resolves with the freshly loaded listing (null if skipped or failed) —
  // a forced reload keeps showing the old rows until the new ones arrive.
  const loadChildren = useCallback(async (folderKey: string, options?: { force?: boolean }): Promise<FolderChildren | null> => {
    const existing = childrenRef.current[folderKey];
    if (!options?.force && existing && existing.status !== "error") return null;

    setChildren((prev) => ({
      ...prev,
      [folderKey]: { status: "loading", folders: prev[folderKey]?.folders ?? [], items: prev[folderKey]?.items ?? [] },
    }));

    try {
      let loaded: FolderChildren;
      if (folderKey === ROOT_FOLDER_KEY) {
        const data = await fetchJson("/api/archive/folders");
        loaded = { status: "loaded", folders: activeOnly(data.folders ?? []), items: [] };
      } else {
        const [foldersData, itemsData] = await Promise.all([
          fetchJson(`/api/archive/folders/${folderKey}/children`),
          fetchJson(`/api/archive/folders/${folderKey}/items`),
        ]);
        loaded = { status: "loaded", folders: activeOnly(foldersData.folders ?? []), items: activeOnly(itemsData.items ?? []) };
      }
      setChildren((prev) => ({ ...prev, [folderKey]: loaded }));
      return loaded;
    } catch {
      setChildren((prev) => ({ ...prev, [folderKey]: { status: "error", folders: [], items: [] } }));
      return null;
    }
  }, []);

  // Quietly re-fetch every listing the tree currently has loaded (after a
  // rename/delete/new shortcut from the tree's ⋯ menu); returns their keys.
  const reloadLoadedChildren = useCallback(() => {
    const keys = Object.keys(childrenRef.current);
    keys.forEach((key) => void loadChildren(key, { force: true }));
    return keys;
  }, [loadChildren]);

  // Keep cached rows' pin stars in sync with toggles made anywhere.
  useArchivePinChanges((change) => {
    setChildren((prev) => {
      let changed = false;
      const next: Record<string, FolderChildren> = {};
      for (const [key, entry] of Object.entries(prev)) {
        const folders = change.kind === "folder" ? applyPinChange(entry.folders, change.id, change.pinned) : entry.folders;
        const items = change.kind === "item" ? applyPinChange(entry.items, change.id, change.pinned) : entry.items;
        changed ||= folders !== entry.folders || items !== entry.items;
        next[key] = folders === entry.folders && items === entry.items ? entry : { ...entry, folders, items };
      }
      return changed ? next : prev;
    });
  });

  const nameForCode = useCallback(
    (code: string) => {
      for (const entry of Object.values(children)) {
        const folder = entry.folders.find((candidate) => candidate.code === code);
        if (folder) return folder.name;
        const item = entry.items.find((candidate) => candidate.code === code && !candidate.isShortcut);
        if (item) return item.name;
      }
      return null;
    },
    [children],
  );

  const setExpanded = useCallback((key: string, open: boolean) => {
    setExpandedState((prev) => {
      if (prev.has(key) === open) return prev;
      const next = new Set(prev);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const expandKeys = useCallback((keys: string[]) => {
    setExpandedState((prev) => {
      if (keys.every((key) => prev.has(key))) return prev;
      const next = new Set(prev);
      keys.forEach((key) => next.add(key));
      return next;
    });
  }, []);

  const refreshAll = useCallback(() => {
    // Drop the cache; expanded nodes reload themselves on next render.
    setChildren({});
    setRefreshVersion((version) => version + 1);
  }, []);

  const value = useMemo<ArchiveExplorerContextValue>(
    () => ({
      published,
      publishLocation,
      children,
      loadChildren,
      reloadLoadedChildren,
      dragged,
      setDragged,
      seedChildren,
      nameForCode,
      expanded,
      setExpanded,
      expandKeys,
      refreshVersion,
      refreshAll,
    }),
    [published, publishLocation, children, loadChildren, reloadLoadedChildren, dragged, seedChildren, nameForCode, expanded, setExpanded, expandKeys, refreshVersion, refreshAll],
  );

  return <ArchiveExplorerContext.Provider value={value}>{content}</ArchiveExplorerContext.Provider>;
}

export function useArchiveExplorer(): ArchiveExplorerContextValue | null {
  return useContext(ArchiveExplorerContext);
}

// Called by archive views once they know exactly where they are (names +
// path loaded) — drives the address bar, Up button, and tree highlighting.
// Pass null while loading; the shell falls back to a URL-derived location.
// No-op outside the explorer shell.
export function useArchiveLocation(location: ArchiveLocation | null) {
  const explorer = useArchiveExplorer();
  const pathname = usePathname();
  const publishLocation = explorer?.publishLocation;
  const key = location ? JSON.stringify(location) : null;

  useEffect(() => {
    if (!publishLocation) return;
    publishLocation(pathname, key ? (JSON.parse(key) as ArchiveLocation) : null);
  }, [publishLocation, pathname, key]);

  useEffect(() => {
    if (!publishLocation) return;
    return () => publishLocation(pathname, null);
  }, [publishLocation, pathname]);
}

// Lets a view that already loaded a folder's contents hand them to the tree,
// so the tree stays in sync after renames/moves/creates without refetching.
export function useSeedArchiveTree() {
  const explorer = useArchiveExplorer();
  return explorer?.seedChildren ?? null;
}
