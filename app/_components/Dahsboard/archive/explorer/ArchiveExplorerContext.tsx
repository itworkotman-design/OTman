"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { ArchiveFolderSummary, ArchiveItemSummary } from "@/app/_components/Dahsboard/archive/types";
import type { ArchiveLocation } from "./location";
import type { ArchivePinChange } from "./pins";

// Cache key for the archive root's own listing (root folders), alongside
// real folder ids.
export const ROOT_FOLDER_KEY = "__root__";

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
  loadChildren: (folderKey: string, options?: { force?: boolean }) => void;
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

  const loadChildren = useCallback((folderKey: string, options?: { force?: boolean }) => {
    const existing = childrenRef.current[folderKey];
    if (!options?.force && existing && existing.status !== "error") return;

    setChildren((prev) => ({
      ...prev,
      [folderKey]: { status: "loading", folders: prev[folderKey]?.folders ?? [], items: prev[folderKey]?.items ?? [] },
    }));

    void (async () => {
      try {
        if (folderKey === ROOT_FOLDER_KEY) {
          const data = await fetchJson("/api/archive/folders");
          setChildren((prev) => ({
            ...prev,
            [folderKey]: { status: "loaded", folders: activeOnly(data.folders ?? []), items: [] },
          }));
          return;
        }

        const [foldersData, itemsData] = await Promise.all([
          fetchJson(`/api/archive/folders/${folderKey}/children`),
          fetchJson(`/api/archive/folders/${folderKey}/items`),
        ]);
        setChildren((prev) => ({
          ...prev,
          [folderKey]: {
            status: "loaded",
            folders: activeOnly(foldersData.folders ?? []),
            items: activeOnly(itemsData.items ?? []),
          },
        }));
      } catch {
        setChildren((prev) => ({ ...prev, [folderKey]: { status: "error", folders: [], items: [] } }));
      }
    })();
  }, []);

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
      seedChildren,
      nameForCode,
      expanded,
      setExpanded,
      expandKeys,
      refreshVersion,
      refreshAll,
    }),
    [published, publishLocation, children, loadChildren, seedChildren, nameForCode, expanded, setExpanded, expandKeys, refreshVersion, refreshAll],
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
