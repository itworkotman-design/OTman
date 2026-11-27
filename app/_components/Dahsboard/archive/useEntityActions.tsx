"use client";

import { useRouter } from "next/navigation";
import { useState, type MouseEvent, type ReactNode } from "react";
import { MoveEntityModal } from "@/app/_components/Dahsboard/archive/MoveEntityModal";
import { RenameEntityModal } from "@/app/_components/Dahsboard/archive/RenameEntityModal";
import { ShortcutEntityModal } from "@/app/_components/Dahsboard/archive/ShortcutEntityModal";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import {
  notifyArchiveContentsChanged,
  notifyArchivePinsChanged,
  useArchiveExplorer,
} from "@/app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext";
import { useTreeDnd } from "@/app/_components/Dahsboard/archive/explorer/ArchiveTreeDnd";
import { entityActionKeys, shortcutInPlaceMessage, type EntityActionKey } from "@/app/_components/Dahsboard/archive/entityActions";

// Per-entry actions (pin, rename, archive, move, add shortcut, delete, go to
// source, copy link) — handlers, labels, icons and modals — shared by the
// main list's row actions (PillActions) and the explorer tree's ⋯ menu
// (explorer/TreeRowMenu). Which actions appear is decided by entityActionKeys.

export type EntityActionsOptions = {
  kind: "folder" | "item";
  id: string;
  name: string;
  // The entry's own page path — Copy link copies origin + href.
  href: string;
  locale: string;
  canEdit: boolean;
  onChanged?: () => void;
  status?: string;
  isPinned?: boolean;
  onPinChanged?: () => void;
  isShortcut?: boolean;
  code?: string;
  // Copy link is admin-only in the main list (historical product decision)
  // but offered to everyone in the tree; defaults to canEdit.
  canCopy?: boolean;
  // Called after a successful delete, after onChanged.
  onDeleted?: () => void;
  // Called after a successful "Move to folder", after onChanged, with the
  // folder it went into.
  onMoved?: (destinationFolderId: string) => void;
  // Restrict to a subset (in this order), e.g. the tree's menu.
  only?: EntityActionKey[];
  // Where the item itself lives. When given, Add shortcut creates the
  // shortcut right there (Windows-style) and the user drags or moves it
  // where it should go, instead of opening the destination dialog.
  shortcutHere?: { folderId: string; sectionId: string | null };
};

export type PillAction = {
  key: string;
  label: string;
  icon: ReactNode;
  onClick: (e: MouseEvent) => void;
  disabled?: boolean;
  active?: boolean;
};

export function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" />
    </svg>
  );
}

export const ICON_BUTTON_CLASS =
  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-logoblue transition-all duration-150 hover:bg-logoblue/10 active:scale-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:active:scale-100";

export const MENU_ITEM_CLASS =
  "flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-textcolor transition-colors hover:bg-linePrimary disabled:cursor-not-allowed disabled:opacity-40";

export function IconSvg({ children }: { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function PencilIcon() {
  return (
    <IconSvg>
      <path d="M4 20h4L18.5 9.5a2.121 2.121 0 0 0-3-3L5 17v3z" />
    </IconSvg>
  );
}

export function TrashIcon() {
  return (
    <IconSvg>
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </IconSvg>
  );
}

export function ArchiveIcon() {
  return (
    <IconSvg>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <line x1="10" y1="13" x2="14" y2="13" />
    </IconSvg>
  );
}

export function LinkIcon() {
  return (
    <IconSvg>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </IconSvg>
  );
}

export function CheckIcon() {
  return (
    <IconSvg>
      <path d="M20 6 9 17l-5-5" />
    </IconSvg>
  );
}

export function MoveIcon() {
  return (
    <IconSvg>
      <path d="M5 9V5a2 2 0 0 1 2-2h4l2 2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 12v5m0-5 2.5 2.5M12 12l-2.5 2.5" />
    </IconSvg>
  );
}

export function ShortcutPlusIcon() {
  return (
    <IconSvg>
      <path d="M13 7h5a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-3" />
      <path d="M4 15V6a2 2 0 0 1 2-2h4l2 2" />
      <path d="M9 15l6-6m0 0h-4m4 0v4" />
    </IconSvg>
  );
}

export function GoToSourceIcon() {
  return (
    <IconSvg>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
    </IconSvg>
  );
}

// Filled rather than stroked so it reads as distinct from the stroked action
// icons — used both as the always-visible settings link (desktop) and the
// "more actions" menu trigger (mobile).
export function DotsIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="19" r="1.75" />
    </svg>
  );
}

export function useEntityActions({
  kind,
  id,
  name,
  href,
  locale,
  canEdit,
  onChanged,
  status,
  isPinned,
  onPinChanged,
  isShortcut,
  code,
  canCopy = canEdit,
  onDeleted,
  onMoved,
  only,
  shortcutHere,
}: EntityActionsOptions) {
  const router = useRouter();
  const explorer = useArchiveExplorer();
  const dnd = useTreeDnd();
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const [pinning, setPinning] = useState(false);

  // A shortcut row's `id` is the shortcut row's OWN id (never the real
  // item's — see listInjectedShortcuts), so pointing Delete at
  // /api/archive/shortcuts/{id} here is what makes it remove only the
  // pointer, never the real item — handleDelete below needs no other change.
  const basePath =
    kind === "folder" ? `/api/archive/folders/${id}` : isShortcut ? `/api/archive/shortcuts/${id}` : `/api/archive/items/${id}`;

  async function handleTogglePin(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (pinning) return;

    try {
      setPinning(true);
      const res = await fetch(`${basePath}/pin`, {
        method: isPinned ? "DELETE" : "POST",
        credentials: "include",
      });
      if (res.ok) {
        onPinChanged?.();
        notifyArchivePinsChanged({ kind, id, pinned: !isPinned });
      }
    } finally {
      setPinning(false);
    }
  }

  async function handleToggleArchive(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!status) return;

    const nextStatus = status === "archived" ? "active" : "archived";

    try {
      setArchiving(true);
      const res = await fetch(`${basePath}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) onChanged?.();
    } finally {
      setArchiving(false);
    }
  }

  async function handleDelete(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    const confirmMessage =
      kind === "folder"
        ? locale === "nb"
          ? `Slette mappen "${name}"?`
          : `Delete the folder "${name}"?`
        : isShortcut
          ? locale === "nb"
            ? `Fjerne snarveien til "${name}"?`
            : `Remove this shortcut to "${name}"?`
          : locale === "nb"
            ? `Slette elementet "${name}"?`
            : `Delete the item "${name}"?`;
    if (!confirm(confirmMessage)) return;

    try {
      setDeleting(true);
      const res = await fetch(basePath, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        onChanged?.();
        onDeleted?.();
      }
    } finally {
      setDeleting(false);
    }
  }

  function handleRename(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setRenameModalOpen(true);
  }

  function handleMove(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setMoveModalOpen(true);
  }

  function handleAddShortcut(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (shortcutHere) void createShortcutHere(shortcutHere);
    else setShortcutModalOpen(true);
  }

  async function createShortcutHere(target: { folderId: string; sectionId: string | null }) {
    let result: { ok: boolean; reason?: string } = { ok: false };
    try {
      const res = await fetch(`/api/archive/items/${id}/shortcut`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: target.folderId, sectionId: target.sectionId }),
      });
      const data = await res.json().catch(() => null);
      result = { ok: res.ok && Boolean(data?.ok), reason: data?.reason };
    } catch {
      // Network failure: reported as the generic error below.
    }

    if (result.ok) {
      // Refresh the tree, and the open folder page refetches quietly when
      // it's the destination (it listens for contents-changed).
      const keys = explorer?.reloadLoadedChildren() ?? [];
      notifyArchiveContentsChanged([...keys, target.folderId]);
    }
    const feedback = shortcutInPlaceMessage(result, name, locale);
    // The explorer's toast when mounted inside it; outside it, an alert for
    // errors only (the new row appearing is feedback enough).
    if (dnd) dnd.notify(feedback.tone, feedback.message);
    else if (feedback.tone === "error") alert(feedback.message);
  }

  function handleGoToSource(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (code) router.push(`/dashboard/archive/${codeToUrlPath(code)}`);
  }

  async function handleCopyLink(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access denied/unavailable — no fallback needed, the
      // button/menu item just silently doesn't show the "Copied!" state.
    }
  }

  // Which actions show is entityActionKeys' job; this flag only decides
  // whether the row's Settings link is offered (admin, real entry, and a
  // caller that refetches after changes).
  const canManageMutations = canEdit && Boolean(onChanged) && !isShortcut;

  const pinLabel = isPinned
    ? locale === "nb"
      ? "Fjern fest"
      : "Unpin"
    : locale === "nb"
      ? kind === "folder"
        ? "Fest mappe"
        : "Fest element"
      : kind === "folder"
        ? "Pin folder"
        : "Pin item";
  const renameLabel = locale === "nb" ? "Gi nytt navn" : "Rename";
  const archiveLabel = status === "archived" ? (locale === "nb" ? "Gjenåpne" : "Unarchive") : locale === "nb" ? "Arkiver" : "Archive";
  const moveLabel = locale === "nb" ? "Flytt til mappe" : "Move to folder";
  const shortcutLabel = locale === "nb" ? "Legg til snarvei" : "Add shortcut";
  const goToSourceLabel = locale === "nb" ? "Gå til kilden" : "Go to source";
  const deleteLabel = isShortcut ? (locale === "nb" ? "Fjern snarvei" : "Remove shortcut") : locale === "nb" ? "Slett" : "Delete";
  const copyLabel = copied ? (locale === "nb" ? "Kopiert!" : "Copied!") : locale === "nb" ? "Kopier lenke" : "Copy link";
  const settingsLabel = locale === "nb" ? "Innstillinger" : "Settings";
  const moreLabel = locale === "nb" ? "Flere handlinger" : "More actions";

  const handlers: Record<EntityActionKey, PillAction> = {
    pin: {
      key: "pin",
      label: pinLabel,
      icon: <StarIcon filled={Boolean(isPinned)} />,
      onClick: handleTogglePin,
      disabled: pinning,
      active: isPinned,
    },
    rename: {
      key: "rename",
      label: renameLabel,
      icon: <PencilIcon />,
      onClick: handleRename,
    },
    archive: {
      key: "archive",
      label: archiveLabel,
      icon: <ArchiveIcon />,
      onClick: handleToggleArchive,
      disabled: archiving,
    },
    move: {
      key: "move",
      label: moveLabel,
      icon: <MoveIcon />,
      onClick: handleMove,
    },
    shortcut: {
      key: "shortcut",
      label: shortcutLabel,
      icon: <ShortcutPlusIcon />,
      onClick: handleAddShortcut,
    },
    delete: {
      key: "delete",
      label: deleteLabel,
      icon: <TrashIcon />,
      onClick: handleDelete,
      disabled: deleting,
    },
    "go-to-source": {
      key: "go-to-source",
      label: goToSourceLabel,
      icon: <GoToSourceIcon />,
      onClick: handleGoToSource,
    },
    copy: {
      key: "copy",
      label: copyLabel,
      icon: copied ? <CheckIcon /> : <LinkIcon />,
      onClick: handleCopyLink,
      active: copied,
    },
  };

  const keys = entityActionKeys({
    kind,
    canEdit,
    hasOnChanged: Boolean(onChanged),
    canPin: Boolean(onPinChanged),
    canCopy,
    isShortcut: Boolean(isShortcut),
    hasStatus: Boolean(status),
    hasCode: Boolean(code),
  });
  const visibleKeys = only ? only.filter((key) => keys.includes(key)) : keys;
  const actions: PillAction[] = visibleKeys.map((key) => handlers[key]);

  const modals: ReactNode = (
    <>
      {moveModalOpen && onChanged && (
        <MoveEntityModal
          kind={isShortcut ? "shortcut" : kind}
          entityId={id}
          entityName={name}
          locale={locale}
          onClose={() => setMoveModalOpen(false)}
          onMoved={(destinationFolderId) => {
            onChanged();
            onMoved?.(destinationFolderId);
          }}
        />
      )}
      {renameModalOpen && onChanged && (
        <RenameEntityModal
          kind={kind}
          entityId={id}
          currentName={name}
          locale={locale}
          onClose={() => setRenameModalOpen(false)}
          onRenamed={onChanged}
        />
      )}
      {shortcutModalOpen && onChanged && (
        <ShortcutEntityModal
          itemId={id}
          itemName={name}
          locale={locale}
          onClose={() => setShortcutModalOpen(false)}
          onShortcutCreated={onChanged}
        />
      )}
    </>
  );

  return {
    actions,
    modals,
    copied,
    canManageMutations,
    settingsLabel,
    moreLabel,
  };
}
