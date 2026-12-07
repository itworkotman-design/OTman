"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getModuleAccess } from "@/lib/users/access";
import { DotsIcon, MENU_ITEM_CLASS, useEntityActions, type PillAction } from "@/app/_components/Dahsboard/archive/useEntityActions";
import type { EntityActionKey } from "@/app/_components/Dahsboard/archive/entityActions";
import { notifyArchiveContentsChanged, useArchiveExplorer } from "./ArchiveExplorerContext";
import { ARCHIVE_BASE } from "./location";
import { placeMenu } from "@/app/_components/Dahsboard/archive/menuPlacement";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import { hrefAfterMove } from "./dragDrop";
import { FilePlusIcon, FolderPlusIcon, TreeAddEntityModal, type TreeAddKind } from "./TreeAddEntityModal";

// The tree row's ⋯ menu: Rename, Pin, Add shortcut, Delete and Share (copy
// link), plus Go to source on shortcut rows. Same handlers, rules and modals
// as the main list's row actions (useEntityActions / entityActionKeys):
// viewers get Pin + Share, archive admins everything. "Move to folder" is
// offered alongside dragging, since dragging doesn't work on touch screens.
// Folder rows (not under "Shared with me") also get "New folder" / "New
// item" for admins (TreeAddEntityModal); the Archive root row has its own
// menu (TreeRootMenu) with just "New folder".
// The menu and its modals are portalled to <body> so the pane's scroll
// container can't clip them and the dashboard sidebar can't cover them.
const TREE_MENU_ACTIONS: EntityActionKey[] = ["rename", "move", "pin", "shortcut", "delete", "go-to-source", "copy"];
const TREE_SHORTCUT_MENU_ACTIONS: EntityActionKey[] = ["move", "delete", "go-to-source", "copy"];

const MENU_WIDTH = 200;

function useIsArchiveAdmin() {
  const currentUser = useCurrentUser();
  return currentUser ? getModuleAccess(currentUser, "ARCHIVE").level === "ADMIN" : false;
}

// "New folder" (+ "New item" unless at the root) entries and the modal they
// open, for the folder `folderId` (null = archive root).
function useAddActions({
  enabled,
  folderId,
  treeKey,
  locale,
}: {
  enabled: boolean;
  folderId: string | null;
  treeKey: string;
  locale: string;
}): { actions: PillAction[]; modal: ReactNode } {
  const [adding, setAdding] = useState<TreeAddKind | null>(null);
  if (!enabled) return { actions: [], modal: null };

  const actions: PillAction[] = [
    { key: "new-folder", label: locale === "nb" ? "Ny mappe" : "New folder", icon: <FolderPlusIcon />, onClick: () => setAdding("folder") },
  ];
  if (folderId) {
    actions.push({ key: "new-item", label: locale === "nb" ? "Nytt element" : "New item", icon: <FilePlusIcon />, onClick: () => setAdding("item") });
  }
  const modal = adding ? (
    <TreeAddEntityModal folderId={folderId} treeKey={treeKey} kind={adding} locale={locale} onClose={() => setAdding(null)} />
  ) : null;
  return { actions, modal };
}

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
  treeKey,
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
  // The row's tree key — expanded after "New folder" / "New item".
  treeKey: string;
}) {
  const explorer = useArchiveExplorer();
  const router = useRouter();
  const pathname = usePathname();
  const isArchiveAdmin = useIsArchiveAdmin();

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
    onMoved: (destinationFolderId) => {
      // Moved the page you're on (or something it lives in): its code path
      // changed, so follow it — same as dragging (ArchiveTreeDnd). A
      // shortcut's own page URL doesn't change.
      if (isShortcut || !explorer || !(pathname === href || pathname.startsWith(`${href}/`))) return;
      void explorer.loadChildren(destinationFolderId, { force: true }).then((listing) => {
        const newCode = (kind === "folder" ? listing?.folders : listing?.items)?.find((row) => row.id === id)?.code;
        if (!newCode) return;
        const next = hrefAfterMove(pathname, href, `${ARCHIVE_BASE}/${codeToUrlPath(newCode)}`);
        if (next) router.replace(next);
      });
    },
    only: isShortcut ? TREE_SHORTCUT_MENU_ACTIONS : TREE_MENU_ACTIONS,
    // Windows-style: create the shortcut right next to the item, then the
    // user drags it where it should go (tree or main list).
    shortcutHere: folderId ? { folderId, sectionId: null } : undefined,
  });

  // Only real folders — items and shortcuts can't hold anything, and
  // "Shared with me" rows stay read-only.
  const add = useAddActions({
    enabled: isArchiveAdmin && !sharedMode && kind === "folder" && !isShortcut,
    folderId: id,
    treeKey,
    locale,
  });

  const entries = actions.map((action) =>
    action.key === "copy" && !action.active ? { ...action, label: locale === "nb" ? "Del (kopier lenke)" : "Share (copy link)" } : action,
  );

  return (
    <TreeMenu
      locale={locale}
      groups={[add.actions, entries]}
      modals={
        <>
          {modals}
          {add.modal}
        </>
      }
    />
  );
}

// The Archive root row's ⋯ menu: "New folder" at the archive root, for
// archive admins (the root holds no items of its own).
export function TreeRootMenu({ locale, treeKey }: { locale: string; treeKey: string }) {
  const isArchiveAdmin = useIsArchiveAdmin();
  const add = useAddActions({ enabled: isArchiveAdmin, folderId: null, treeKey, locale });
  return <TreeMenu locale={locale} groups={[add.actions]} modals={add.modal} />;
}

// The ⋯ button and its popup. `groups` render top to bottom, with a divider
// between non-empty groups.
function TreeMenu({ locale, groups, modals }: { locale: string; groups: PillAction[][]; modals: ReactNode }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // The menu first mounts off-screen; its measured height then decides
  // whether it opens below the button or flips above it (see placeMenu).
  // Written straight to the element (no state → no extra render).
  useLayoutEffect(() => {
    const menuEl = menuRef.current;
    const trigger = buttonRef.current?.getBoundingClientRect();
    if (!open || !menuEl || !trigger) return;
    const pos = placeMenu(
      trigger,
      { width: MENU_WIDTH, height: menuEl.getBoundingClientRect().height },
      { width: window.innerWidth, height: window.innerHeight },
    );
    menuEl.style.top = `${pos.top}px`;
    menuEl.style.left = `${pos.left}px`;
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

  const nonEmptyGroups = groups.filter((group) => group.length > 0);

  const label = locale === "nb" ? "Flere handlinger" : "More actions";

  return (
    <>
      {nonEmptyGroups.length > 0 && (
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
      )}

      {typeof document !== "undefined" &&
        createPortal(
          <>
            {open && nonEmptyGroups.length > 0 && (
              <div
                ref={menuRef}
                role="menu"
                className="fixed z-[60] overflow-hidden rounded-2xl border border-lineSecondary bg-white text-left shadow-lg"
                style={{ top: -9999, left: -9999, width: MENU_WIDTH }}
              >
                {nonEmptyGroups.map((group, index) => (
                  <div key={index} role="none" className={index > 0 ? "border-t border-lineSecondary" : undefined}>
                    {group.map((action) => (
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
                        {action.label}
                      </button>
                    ))}
                  </div>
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
