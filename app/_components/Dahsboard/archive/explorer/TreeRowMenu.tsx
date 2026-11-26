"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getModuleAccess } from "@/lib/users/access";
import { DotsIcon, MENU_ITEM_CLASS, useEntityActions } from "@/app/_components/Dahsboard/archive/useEntityActions";
import type { EntityActionKey } from "@/app/_components/Dahsboard/archive/entityActions";
import { notifyArchiveContentsChanged, useArchiveExplorer } from "./ArchiveExplorerContext";
import { useTreeDnd } from "./ArchiveTreeDnd";
import { ARCHIVE_BASE } from "./location";

// The tree row's ⋯ menu: Rename, Pin, Add shortcut, Delete and Share (copy
// link), plus Go to source on shortcut rows. Same handlers, rules and modals
// as the main list's row actions (useEntityActions / entityActionKeys):
// viewers get Pin + Share, archive admins everything. Moving is done by
// dragging in the tree, so it isn't repeated here. The menu and its modals
// are portalled to <body> so the pane's scroll container can't clip them
// and the dashboard sidebar can't cover them.
const TREE_MENU_ACTIONS: EntityActionKey[] = ["rename", "pin", "shortcut", "delete", "go-to-source", "copy"];
// Folders and items are moved by dragging; shortcut rows also get "Move to
// folder" (works on touch, where dragging doesn't).
const TREE_SHORTCUT_MENU_ACTIONS: EntityActionKey[] = ["move", "delete", "go-to-source", "copy"];

const MENU_WIDTH = 200;

export function TreeRowMenu({
  kind,
  id,
  name,
  href,
  code,
  locale,
  isPinned,
  isShortcut,
  sharedMode,
  folderId,
}: {
  kind: "folder" | "item";
  id: string;
  name: string;
  href: string;
  code: string;
  locale: string;
  isPinned: boolean;
  isShortcut: boolean;
  // Rows under "Shared with me": the viewer may not reach the code path, so
  // only Share (copy link) is offered there.
  sharedMode: boolean;
  // The item's own (real) folder — where "Add shortcut" creates it.
  folderId?: string;
}) {
  const explorer = useArchiveExplorer();
  const dnd = useTreeDnd();
  const router = useRouter();
  const pathname = usePathname();
  const currentUser = useCurrentUser();
  const isArchiveAdmin = currentUser ? getModuleAccess(currentUser, "ARCHIVE").level === "ADMIN" : false;

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  async function createShortcutHere(targetFolderId: string) {
    const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
    try {
      const res = await fetch(`/api/archive/items/${id}/shortcut`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: targetFolderId, sectionId: null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        dnd?.notify(
          "error",
          data?.reason === "DUPLICATE"
            ? t("Det finnes allerede en snarvei hit.", "There's already a shortcut to this here.")
            : t("Kunne ikke legge til snarvei.", "Couldn't add the shortcut."),
        );
        return;
      }
      const keys = explorer?.reloadLoadedChildren() ?? [];
      notifyArchiveContentsChanged([...keys, targetFolderId]);
      dnd?.notify(
        "success",
        t(`Snarvei til «${name}» laget – dra den dit du vil ha den`, `Shortcut to "${name}" created – drag it where you want it`),
      );
    } catch {
      dnd?.notify("error", t("Kunne ikke legge til snarvei.", "Couldn't add the shortcut."));
    }
  }

  const { actions, modals } = useEntityActions({
    kind,
    id,
    name,
    href,
    locale,
    code,
    canEdit: isArchiveAdmin && !sharedMode,
    canCopy: true,
    isPinned,
    isShortcut,
    // Pin state comes back through the pin-changed event (the tree's cache
    // and Quick access both listen), so nothing to do here.
    onPinChanged: sharedMode ? undefined : () => {},
    onChanged: () => {
      // Rename / delete / new shortcut: refresh what the tree shows, and let
      // the open page refetch quietly if it's affected (or is this entry).
      const keys = explorer?.reloadLoadedChildren() ?? [];
      notifyArchiveContentsChanged([...keys, id]);
    },
    onDeleted: () => {
      // Deleted the page you're on (or something it lives in): go up.
      if (pathname === href || pathname.startsWith(`${href}/`)) {
        const parent = isShortcut ? ARCHIVE_BASE : href.slice(0, href.lastIndexOf("/"));
        router.push(parent.startsWith(ARCHIVE_BASE) ? parent : ARCHIVE_BASE);
      }
    },
    only: isShortcut ? TREE_SHORTCUT_MENU_ACTIONS : TREE_MENU_ACTIONS,
    // Windows-style: create the shortcut right next to the item, then the
    // user drags it where it should go (tree or main list).
    onAddShortcut: folderId ? () => void createShortcutHere(folderId) : undefined,
  });

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
    setPosition({ top: rect.bottom + 4, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function close(event: Event) {
      const target = event.target as Node | null;
      if (event.type === "pointerdown" && (menuRef.current?.contains(target) || buttonRef.current?.contains(target))) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    // The menu is positioned once; scrolling the tree/page would detach it.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (actions.length === 0) return null;

  const label = locale === "nb" ? "Flere handlinger" : "More actions";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        tabIndex={-1}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className={`ml-0.5 grid h-6 w-6 shrink-0 place-items-center rounded text-textColorThird transition-opacity hover:bg-black/5 hover:text-textcolor focus-visible:opacity-100 [@media(hover:none)]:opacity-100 ${
          open ? "bg-black/5 text-textcolor opacity-100" : "opacity-0 group-hover/row:opacity-100"
        }`}
      >
        <span className="scale-[0.8]">
          <DotsIcon />
        </span>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <>
            {open && position && (
              <div
                ref={menuRef}
                role="menu"
                className="fixed z-[60] overflow-hidden rounded-2xl border border-lineSecondary bg-white text-left shadow-lg"
                style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
              >
                {actions.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    role="menuitem"
                    className={MENU_ITEM_CLASS}
                    disabled={action.disabled}
                    onClick={(event) => {
                      void action.onClick(event);
                      // Keep the menu up for Copy so "Copied!" is visible.
                      if (action.key !== "copy") setOpen(false);
                    }}
                  >
                    {action.icon}
                    {action.key === "copy" && !action.active
                      ? locale === "nb"
                        ? "Del (kopier lenke)"
                        : "Share (copy link)"
                      : action.label}
                  </button>
                ))}
              </div>
            )}
            {modals}
          </>,
          document.body,
        )}
    </>
  );
}
