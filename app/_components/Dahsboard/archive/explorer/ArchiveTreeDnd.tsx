"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import { notifyArchiveContentsChanged, useArchiveExplorer } from "./ArchiveExplorerContext";
import {
  DRAG_MIME,
  HOVER_EXPAND_MS,
  canDropOn,
  hrefAfterMove,
  listingKeysContaining,
  moveRequest,
  type DraggedEntry,
  type DropTarget,
} from "./dragDrop";
import { ARCHIVE_BASE, ROOT_FOLDER_KEY } from "./location";

// Explorer-style drag & drop for the archive tree pane: drag a folder or
// item onto a folder to move it there. Hovering a collapsed folder while
// dragging opens it after HOVER_EXPAND_MS so you can keep going deeper, and
// the pane auto-scrolls near its edges. Moves go through the same
// admin-only endpoints as the "Move to folder" modal (landing in the
// destination's Ungrouped bucket); a toast offers Undo when the move can be
// reversed. Only rendered for archive admins in "code" (non-shared) mode.

type Toast = { id: number; tone: "success" | "error"; message: string; undo?: () => void };

type TreeDndValue = {
  dragged: DraggedEntry | null;
  dropKey: string | null;
  startDrag: (entry: DraggedEntry, event: DragEvent) => void;
  endDrag: () => void;
  // Show the explorer's bottom toast (also used by the tree's ⋯ menu).
  notify: (tone: "success" | "error", message: string) => void;
  // Handlers for a folder row that can receive drops.
  dropHandlers: (target: DropTarget & { name: string; expandable: boolean; expanded: boolean }) => {
    onDragEnter: (event: DragEvent) => void;
    onDragOver: (event: DragEvent) => void;
    onDragLeave: (event: DragEvent) => void;
    onDrop: (event: DragEvent) => void;
  };
};

const TreeDndContext = createContext<TreeDndValue | null>(null);

export function useTreeDnd() {
  return useContext(TreeDndContext);
}

const REASON_TEXT: Record<string, { nb: string; en: string }> = {
  CYCLE: { nb: "Kan ikke flytte en mappe inn i seg selv.", en: "Can't move a folder into itself." },
  SAME_FOLDER: { nb: "Den ligger allerede i denne mappen.", en: "It's already in that folder." },
  FORBIDDEN: { nb: "Du har ikke tilgang til å flytte dette.", en: "You don't have permission to move this." },
  DUPLICATE: { nb: "Den mappen har allerede en snarvei til dette.", en: "That folder already has a shortcut to this." },
};

export function TreeDndProvider({ locale, enabled, children }: { locale: string; enabled: boolean; children: ReactNode }) {
  const explorer = useArchiveExplorer();
  const router = useRouter();
  const pathname = usePathname();
  // Shared with the main list (EntityPill rows can start a drag too), so it
  // lives in the explorer context rather than here.
  const dragged = explorer?.dragged ?? null;
  const setDragged = useMemo(() => explorer?.setDragged ?? (() => {}), [explorer?.setDragged]);
  const [dropKeyState, setDropKey] = useState<string | null>(null);
  // A drag that ended elsewhere (e.g. dropped back on the main list) leaves
  // no stale highlight behind.
  const dropKey = dragged ? dropKeyState : null;
  const [toast, setToast] = useState<Toast | null>(null);
  const hoverTimer = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const t = useCallback((nb: string, en: string) => (locale === "nb" ? nb : en), [locale]);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current.timer);
    hoverTimer.current = null;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

const notify = useCallback((tone: "success" | "error", message: string) => setToast({ id: Date.now(), tone, message }), []);
  const endDrag = useCallback(() => {
    setDragged(null);
    setDropKey(null);
    clearHoverTimer();
  }, [clearHoverTimer, setDragged]);

  // Pending hover-to-open timer must not fire after the drag is over.
  useEffect(() => {
    if (!dragged) clearHoverTimer();
  }, [dragged, clearHoverTimer]);

  const startDrag = useCallback(
    (entry: DraggedEntry, event: DragEvent) => {
      startArchiveDrag(entry, event);
      setDragged(entry);
    },
    [setDragged],
  );

  type PerformMove = (entry: DraggedEntry, target: DropTarget & { name: string }, isUndo?: boolean) => Promise<void>;
  const performMoveRef = useRef<PerformMove | null>(null);

  const performMove = useCallback(
    async (entry: DraggedEntry, target: DropTarget & { name: string }, isUndo = false) => {
      if (!explorer) return;

      // Folders can't be moved back to the archive root (see moveFolder.ts),
      // so taking one out of the root is the one move that can't be undone.
      if (!isUndo && entry.kind === "folder" && entry.parentFolderId === ROOT_FOLDER_KEY) {
        const ok = window.confirm(
          t(
            `Flytte «${entry.name}» inn i «${target.name}»? Mapper på toppnivå kan ikke flyttes tilbake til toppen etterpå.`,
            `Move "${entry.name}" into "${target.name}"? Top-level folders can't be moved back to the top level afterwards.`,
          ),
        );
        if (!ok) return;
      }

      // Where the moved entry is listed now, and its current URL (to follow
      // it if the open page is it or inside it — codes change on move).
      const fromKeys = listingKeysContaining(explorer.children, entry.kind, entry.id);
      const oldCode = fromKeys
        .map((key) => explorer.children[key])
        .flatMap((listing): { id: string; code: string }[] => (entry.kind === "folder" ? listing.folders : listing.items))
        .find((row) => row.id === entry.id)?.code;

      const request = moveRequest(entry.kind, entry.id, target.folderId);
      let reason: string | undefined;
      try {
        const res = await fetch(request.url, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request.body),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) reason = data?.reason ?? (res.status === 403 ? "FORBIDDEN" : "UNKNOWN");
      } catch {
        reason = "UNKNOWN";
      }

      if (reason) {
        const text = REASON_TEXT[reason];
        setToast({ id: Date.now(), tone: "error", message: text ? t(text.nb, text.en) : t("Kunne ikke flytte.", "Couldn't move it.") });
        return;
      }

      // Refresh every listing that showed it plus the destination, and open
      // the destination so the result is visible.
      fromKeys.filter((key) => key !== target.folderId).forEach((key) => void explorer.loadChildren(key, { force: true }));
      const destination = await explorer.loadChildren(target.folderId, { force: true });
      if (target.treeKey) explorer.setExpanded(target.treeKey, true);
      notifyArchiveContentsChanged([...fromKeys, target.folderId]);

      const newCode = (entry.kind === "folder" ? destination?.folders : destination?.items)?.find((row) => row.id === entry.id)?.code;
      // A shortcut's row code is its SOURCE item's code, and its own page
      // (/shortcut/:id) doesn't change URL — nothing to follow.
      if (entry.kind !== "shortcut" && oldCode && newCode) {
        const next = hrefAfterMove(pathname, `${ARCHIVE_BASE}/${codeToUrlPath(oldCode)}`, `${ARCHIVE_BASE}/${codeToUrlPath(newCode)}`);
        if (next) router.replace(next);
      }

      const originalParent = entry.parentFolderId;
      const canUndo = !isUndo && !!originalParent && originalParent !== ROOT_FOLDER_KEY;
      setToast({
        id: Date.now(),
        tone: "success",
        message: isUndo
          ? t(`Angret – «${entry.name}» er tilbake`, `Undone – "${entry.name}" is back`)
          : t(`Flyttet «${entry.name}» til «${target.name}»`, `Moved "${entry.name}" to "${target.name}"`),
        undo: canUndo
          ? () => {
              setToast(null);
              void performMoveRef.current?.(
                { ...entry, parentFolderId: target.folderId, treeKey: `${target.treeKey}/${entry.kind === "folder" ? entry.id : `item-${entry.id}`}` },
                { folderId: originalParent!, treeKey: "", name: "" },
                true,
              );
            }
          : undefined,
      });
    },
    [explorer, pathname, router, t],
  );

  // Lets the Undo button (created inside performMove) call the latest performMove.
  useEffect(() => {
    performMoveRef.current = performMove;
  }, [performMove]);

  const dropHandlers = useCallback<TreeDndValue["dropHandlers"]>(
    (target) => {
      const accepts = () => !!dragged && canDropOn(dragged, target);

      function scheduleExpand() {
        if (!target.expandable || target.expanded) return;
        if (hoverTimer.current?.key === target.treeKey) return;
        clearHoverTimer();
        hoverTimer.current = {
          key: target.treeKey,
          timer: setTimeout(() => {
            explorer?.setExpanded(target.treeKey, true);
            hoverTimer.current = null;
          }, HOVER_EXPAND_MS),
        };
      }

      return {
        onDragEnter: (event) => {
          if (!dragged) return;
          // Opening on hover works even for folders you can't drop into
          // (e.g. the dragged folder's own parent), so you can pass through.
          scheduleExpand();
          if (!accepts()) return;
          event.preventDefault();
          setDropKey(target.treeKey);
        },
        onDragOver: (event) => {
          if (!dragged) return;
          scheduleExpand();
          if (!accepts()) {
            event.dataTransfer.dropEffect = "none";
            return;
          }
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          if (dropKey !== target.treeKey) setDropKey(target.treeKey);
        },
        onDragLeave: (event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          if (hoverTimer.current?.key === target.treeKey) clearHoverTimer();
          setDropKey((key) => (key === target.treeKey ? null : key));
        },
        onDrop: (event) => {
          event.preventDefault();
          const entry = dragged;
          endDrag();
          if (entry && canDropOn(entry, target)) void performMove(entry, target);
        },
      };
    },
    [dragged, dropKey, explorer, clearHoverTimer, endDrag, performMove],
  );

  const value = useMemo<TreeDndValue | null>(
    () => (enabled ? { dragged, dropKey, startDrag, endDrag, dropHandlers, notify } : null),
    [enabled, dragged, dropKey, startDrag, endDrag, dropHandlers, notify],
  );

  return (
    <TreeDndContext.Provider value={value}>
      {children}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === "error" ? "border-red-200 text-red-600" : "border-lineSecondary text-textcolor"
          }`}
          style={{ left: "calc(var(--dash-sidebar-width, 0px) + 1rem)" }}
        >
          <span className="min-w-0 truncate">{toast.message}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo} className="shrink-0 font-semibold text-logoblue hover:underline">
              {t("Angre", "Undo")}
            </button>
          )}
          <button type="button" onClick={() => setToast(null)} aria-label={t("Lukk", "Close")} className="shrink-0 text-textColorThird hover:text-textcolor">
            ×
          </button>
        </div>
      )}
    </TreeDndContext.Provider>
  );
}

// While dragging, scroll the pane when the pointer nears its top/bottom
// edge so far-away folders are reachable.
export function autoScrollOnDrag(container: HTMLElement, clientY: number) {
  const EDGE = 36;
  const rect = container.getBoundingClientRect();
  if (clientY < rect.top + EDGE) container.scrollTop -= Math.ceil((rect.top + EDGE - clientY) / 3);
  else if (clientY > rect.bottom - EDGE) container.scrollTop += Math.ceil((clientY - (rect.bottom - EDGE)) / 3);
}

// Shared drag-start bookkeeping for tree rows and main-list rows.
export function startArchiveDrag(entry: DraggedEntry, event: DragEvent) {
  event.dataTransfer.effectAllowed = "move";
  // Firefox only starts a drag when some data is set.
  event.dataTransfer.setData(DRAG_MIME, `${entry.kind}:${entry.id}`);
}

// Drag props for a main-list row (EntityPill): lets it be dropped onto a
// folder in the explorer tree. No-op outside the explorer shell or when the
// row isn't movable (`entry` undefined).
export function useMainListRowDrag(entry: DraggedEntry | undefined) {
  const explorer = useArchiveExplorer();
  const setDragged = explorer?.setDragged;
  if (!setDragged || !entry) return {};
  return {
    draggable: true,
    onDragStart: (event: DragEvent) => {
      startArchiveDrag(entry, event);
      setDragged(entry);
    },
    onDragEnd: () => setDragged(null),
  };
}
