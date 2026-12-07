"use client";

import { useEffect, useState } from "react";
import type { ArchiveFolderSummary } from "@/app/_components/Dahsboard/archive/types";

type BreadcrumbEntry = { id: string | null; name: string };

type SubmitResult = { ok: true } | { ok: false; reason?: string };

type DestinationPickerProps = {
  // Only "folder" ever triggers the self-exclusion filter below — passing
  // "item" is already a no-op there, so callers that only ever move/shortcut
  // items (e.g. ShortcutEntityModal) can safely hardcode "item".
  kind: "item" | "folder";
  entityId: string;
  entityName: string;
  locale: string;
  title: string;
  confirmHereLabel: string;
  onClose: () => void;
  onSubmit: (folderId: string) => Promise<SubmitResult>;
  errorText: (reason: string | undefined) => string;
  onSuccess: () => void;
};

// Destination picker — deliberately mirrors the real archive browsing UI
// (breadcrumb + folder list, drill in/out) rather than a search box, per
// explicit user request: browse to a folder, then confirm it. The archive
// root itself is never a selectable destination (see moveFolder.ts's
// file-top comment on why root moves were removed) — you can only browse
// through it to reach a real folder. Shared by MoveEntityModal and
// ShortcutEntityModal — the only difference between the two is what
// `onSubmit` actually does with the chosen folderId.
export function DestinationPicker({
  kind,
  entityId,
  entityName,
  locale,
  title,
  confirmHereLabel,
  onClose,
  onSubmit,
  errorText,
  onSuccess,
}: DestinationPickerProps) {
  const [path, setPath] = useState<BreadcrumbEntry[]>([{ id: null, name: locale === "nb" ? "Arkiv" : "Archive" }]);
  const currentFolderId = path[path.length - 1].id;
  const atRoot = currentFolderId === null;

  const [folders, setFolders] = useState<ArchiveFolderSummary[]>([]);
  const [loadingBrowse, setLoadingBrowse] = useState(true);
  const [browseError, setBrowseError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        setLoadingBrowse(true);
        setBrowseError("");

        const foldersUrl = currentFolderId ? `/api/archive/folders/${currentFolderId}/children` : "/api/archive/folders";
        const foldersRes = await fetch(foldersUrl, { credentials: "include", cache: "no-store" });
        const foldersData = await foldersRes.json().catch(() => null);
        if (cancelled) return;

        if (!foldersRes.ok || !foldersData?.ok) {
          setBrowseError(foldersData?.reason || "Failed to load folders");
          setFolders([]);
          return;
        }

        // Exclude the folder being moved from its own parent's listing —
        // besides being a nonsensical destination, this also makes every
        // one of its descendants unreachable via drill-down (they can only
        // be reached by navigating through their ancestor, which is now
        // hidden), so no separate client-side cycle-filtering is needed.
        const list: ArchiveFolderSummary[] = (foldersData.folders ?? []).filter(
          (f: ArchiveFolderSummary) => !(kind === "folder" && f.id === entityId),
        );
        setFolders(list);
      } catch {
        if (!cancelled) {
          setBrowseError("Failed to load folders");
          setFolders([]);
        }
      } finally {
        if (!cancelled) setLoadingBrowse(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentFolderId, kind, entityId]);

  function enterFolder(folder: ArchiveFolderSummary) {
    setPath((prev) => [...prev, { id: folder.id, name: folder.name }]);
    setError("");
  }

  function jumpTo(index: number) {
    setPath((prev) => prev.slice(0, index + 1));
    setError("");
  }

  async function submitHere() {
    if (!currentFolderId) return;
    try {
      setSubmitting(true);
      setError("");

      const result = await onSubmit(currentFolderId);
      if (!result.ok) {
        setError(errorText(result.reason));
        return;
      }
      onSuccess();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 min-w-0 truncate text-lg font-bold text-textcolor">
          {title} &ldquo;{entityName}&rdquo;
        </h2>

        <div className="mb-3 flex flex-wrap items-center gap-1 text-sm text-textColorThird">
          {path.map((entry, index) => (
            <span key={index} className="flex items-center gap-1">
              {index > 0 && <span>/</span>}
              {index === path.length - 1 ? (
                <span className="font-semibold text-textcolor">{entry.name}</span>
              ) : (
                <button type="button" className="hover:underline" onClick={() => jumpTo(index)}>
                  {entry.name}
                </button>
              )}
            </span>
          ))}
        </div>

        {error && <p className="mb-3 text-sm font-medium text-red-600">{error}</p>}

        <div className="scrollbar-always min-h-0 flex-1 overflow-y-auto">
          {loadingBrowse ? (
            <p className="py-4 text-center text-sm text-textColorThird">
              {locale === "nb" ? "Laster..." : "Loading..."}
            </p>
          ) : browseError ? (
            <p className="py-4 text-center text-sm font-medium text-red-600">{browseError}</p>
          ) : folders.length === 0 ? (
            <p className="py-4 text-center text-sm text-textColorThird">
              {locale === "nb" ? "Ingen undermapper" : "No subfolders"}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  className="flex items-stretch overflow-hidden rounded-xl border border-lineSecondary text-left transition-colors hover:border-logoblue hover:bg-linePrimary/40"
                  onClick={() => enterFolder(folder)}
                >
                  <span className="flex shrink-0 items-center justify-center bg-logoblue px-2.5 text-xs font-semibold tabular-nums text-white">
                    {folder.code}
                  </span>
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0 truncate font-medium text-logoblue">{folder.name}</span>
                    <span className="shrink-0 text-textColorThird">›</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Close and (while browsing a real folder) the confirm
            button sit together at the bottom, like a standard dialog. */}
        <div className="mt-4 flex shrink-0 items-center justify-end gap-2 border-t border-lineSecondary pt-4">
          <button type="button" className="customButtonDefault" onClick={onClose}>
            {locale === "nb" ? "Lukk" : "Close"}
          </button>
          {!atRoot && (
            <button
              type="button"
              className="customButtonEnabled"
              onClick={() => void submitHere()}
              disabled={submitting}
            >
              {submitting ? "..." : confirmHereLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
