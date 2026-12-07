"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getModuleAccess } from "@/lib/users/access";
import { MENU_ITEM_CLASS } from "@/app/_components/Dahsboard/archive/useEntityActions";
import { FilePlusIcon, FolderPlusIcon, TreeAddEntityModal, type TreeAddKind } from "./TreeAddEntityModal";
import { addTargetFor, type ArchiveLocation } from "./location";

// The toolbar's blue "+ New" button (left of the navigation-pane toggle), for archive
// admins: it looks at where you are (addTargetFor) and offers "New folder" at
// the archive root, or "New folder" / "New item" inside a folder or on an
// item (added to that item's folder). Disabled where there's nowhere to add
// (search, recoverable, Shared with me). Uses the tree menu's
// TreeAddEntityModal, so a create refreshes the tree and the open page the
// same way. The modal is portalled to <body>: the toolbar's backdrop blur
// would otherwise become the containing block of its fixed overlay.
export function ArchiveAddButton({ locale, location }: { locale: string; location: ArchiveLocation }) {
  const currentUser = useCurrentUser();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState<TreeAddKind | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const isArchiveAdmin = currentUser ? getModuleAccess(currentUser, "ARCHIVE").level === "ADMIN" : false;
  if (!isArchiveAdmin) return null;

  const target = addTargetFor(pathname, location);
  const label = target ? t("Ny", "New") : t("Kan ikke legge til her", "Nothing can be added here");

  function choose(kind: TreeAddKind) {
    setMenuOpen(false);
    setAdding(kind);
  }

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        disabled={!target}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title={label}
        className="flex h-8 items-center gap-1 rounded-md bg-logoblue pl-2 pr-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-logoblue/90 active:scale-95 disabled:pointer-events-none disabled:bg-linePrimary disabled:text-textColorThird/60 disabled:shadow-none"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        {t("Ny", "New")}
      </button>

      {menuOpen && target && (
        <div role="menu" className="absolute left-0 top-[calc(100%+4px)] z-30 w-48 rounded-lg border border-lineSecondary bg-white py-1 shadow-lg">
          <button type="button" role="menuitem" className={MENU_ITEM_CLASS} onClick={() => choose("folder")}>
            <FolderPlusIcon />
            {t("Ny mappe", "New folder")}
          </button>
          {target.kinds.includes("item") && (
            <button type="button" role="menuitem" className={MENU_ITEM_CLASS} onClick={() => choose("item")}>
              <FilePlusIcon />
              {t("Nytt element", "New item")}
            </button>
          )}
        </div>
      )}

      {adding &&
        target &&
        createPortal(
          <TreeAddEntityModal
            folderId={target.folderId}
            treeKey={target.treeKey}
            kind={adding}
            locale={locale}
            onClose={() => setAdding(null)}
          />,
          document.body,
        )}
    </div>
  );
}
