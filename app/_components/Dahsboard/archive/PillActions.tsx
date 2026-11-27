"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeMenu } from "@/app/_components/Dahsboard/archive/menuPlacement";
import { DotsIcon, ICON_BUTTON_CLASS, MENU_ITEM_CLASS, useEntityActions } from "@/app/_components/Dahsboard/archive/useEntityActions";

type PillActionsProps = {
  kind: "folder" | "item";
  id: string;
  name: string;
  // The pill's own link path (e.g. "/dashboard/archive/1/2F") — the share
  // button copies `location.origin + href`, not the API resource, and the
  // settings kebab links to `${href}/settings`.
  href: string;
  locale: string;
  // Every action in here — pin, rename, archive-toggle, move, delete,
  // settings, and Copy Link — is admin-only. EntityPill only mounts this
  // component at all when its mode is "admin"; this prop is always true in
  // practice, kept as an explicit prop rather than assumed so the gating
  // stays visible at the call site.
  canEdit: boolean;
  // Re-fetches the parent view's folders/items list after a mutation, since
  // the pill itself doesn't own that list. Only meaningful (and only
  // required in practice) when canEdit is true; callers with nowhere
  // sensible for admin actions (e.g. the archive root page's plain browsing
  // list) can omit it — the rename/archive/move/delete/settings actions stay
  // hidden without it even if canEdit is true.
  onChanged?: () => void;
  // Current status — when given, an Archive/Unarchive toggle action is
  // available alongside rename/delete/share, self-contained the same way
  // delete is (PATCHes status directly, then calls onChanged).
  status?: string;
  // Backed by the package's real per-user pinFolder/unpinFolder or
  // pinItem/unpinItem (0.2.0 delivery) — the pin action is only offered when
  // both canEdit and onPinChanged are given, so callers with nowhere
  // sensible for pinning (e.g. the root settings modal's management rows)
  // just omit onPinChanged.
  isPinned?: boolean;
  onPinChanged?: () => void;
  // True only for a shortcut's injected display row — swaps the action set
  // to Go-to-source (plus Delete/Copy-link) instead of the real-item CRUD
  // bundle, since this row is a pointer, not the real item. `code` is the
  // SOURCE item's own real dotted code, needed to build the Go-to-source
  // link (present on every item pill, real or shortcut).
  isShortcut?: boolean;
  code?: string;
  // Where the item lives — Add shortcut then creates the shortcut right
  // there instead of asking for a destination (see useEntityActions).
  shortcutHere?: { folderId: string; sectionId: string | null };
};

// Trailing action zone on a folder/item pill (see EntityPill) — everything
// inside is admin-only, so EntityPill only mounts this at all when its mode
// is "admin". Two independent presentations of the same underlying action
// list, one visible at a time by breakpoint:
//   - Desktop (sm and up): a fixed one-button trailing slot (settings kebab,
//     Go to source on shortcuts, or an empty spacer) plus a hover-reveal icon
//     bar floating over the row to its left. The bar is absolutely
//     positioned, so it never adds layout width — every admin row's gutter
//     is identical and the value columns always line up with the header.
//     Its background is the opaque equivalent of the row's hover tint
//     (linePrimary = 4% black on white → #f5f5f5) so it blends into the
//     hovered row while still hiding the values underneath.
//   - Mobile (below sm): a single "..." trigger that opens a dropdown
//     listing the same actions as text rows, since hover has no equivalent
//     on touch.
// Rename opens RenameEntityModal (matching this row's other modal action,
// MoveEntityModal) rather than an inline input — not meant to replace
// EntitySettingsPanel's Details tab for anything fancier.
export function PillActions({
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
  shortcutHere,
}: PillActionsProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      setMobileMenuOpen(false);
    }
    // The menu is fixed-positioned, so it would drift from its button on
    // scroll — just close it instead.
    function close() {
      setMobileMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [mobileMenuOpen]);

  // Measure after the menu mounts (off-screen) so its real height decides
  // whether it opens below or above the button.
  useLayoutEffect(() => {
    if (!mobileMenuOpen) {
      setMenuPos(null);
      return;
    }
    const trigger = triggerRef.current?.getBoundingClientRect();
    const popup = popupRef.current?.getBoundingClientRect();
    if (!trigger || !popup) return;
    setMenuPos(
      placeMenu(trigger, { width: popup.width, height: popup.height }, { width: window.innerWidth, height: window.innerHeight }),
    );
  }, [mobileMenuOpen]);

  const { actions, modals, copied, canManageMutations, settingsLabel, moreLabel } = useEntityActions({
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
    shortcutHere,
  });
  // Desktop only: Go to source sits in the fixed trailing slot instead of the
  // hover bar (see the desktop block below).
  const goToSourceAction = actions.find((action) => action.key === "go-to-source");
  const hoverActions = actions.filter((action) => action.key !== "go-to-source");

  return (
    <div className="flex shrink-0 items-center">
      {/* Desktop: the trailing gutter is always exactly one icon-button slot
          wide, whatever actions the row has, so the value columns of every
          row (and PillFieldsHeader's labels) line up. The slot holds the
          settings kebab, or Go to source on a shortcut row (it has no
          settings — see canManageMutations), or an empty spacer. The rest of
          the actions float over the row's value columns on hover (absolute,
          so they never take layout width). */}
      <div className="relative hidden shrink-0 items-center px-3 sm:flex">
        <div className="pointer-events-none absolute right-full top-1/2 flex -translate-y-1/2 items-center gap-1 bg-[#f5f5f5] opacity-0 transition-opacity duration-150 group-hover/pill:pointer-events-auto group-hover/pill:opacity-100">
          {hoverActions.map((action) => (
            <button
              key={action.key}
              type="button"
              className={`${ICON_BUTTON_CLASS} ${action.active ? "text-logoblue" : ""} ${
                action.key === "copy" && copied ? "bg-green-500/15 text-green-600 hover:bg-green-500/15" : ""
              }`}
              onClick={(e) => void action.onClick(e)}
              disabled={action.disabled}
              title={action.label}
              aria-label={action.label}
              aria-pressed={action.key === "pin" ? isPinned : undefined}
            >
              {action.icon}
            </button>
          ))}
        </div>

        {canManageMutations ? (
          <Link href={`${href}/settings`} className={ICON_BUTTON_CLASS} title={settingsLabel} aria-label={settingsLabel}>
            <DotsIcon />
          </Link>
        ) : goToSourceAction ? (
          <button
            type="button"
            className={ICON_BUTTON_CLASS}
            onClick={(e) => void goToSourceAction.onClick(e)}
            title={goToSourceAction.label}
            aria-label={goToSourceAction.label}
          >
            {goToSourceAction.icon}
          </button>
        ) : (
          <span className="h-8 w-8 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Mobile: one tap target opens a dropdown with the same actions as
          text rows, since hover-reveal has no touch equivalent. */}
      <div ref={menuRef} className="relative shrink-0 px-3 sm:hidden">
        <button
          ref={triggerRef}
          type="button"
          className={ICON_BUTTON_CLASS}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMobileMenuOpen((open) => !open);
          }}
          title={moreLabel}
          aria-label={moreLabel}
          aria-expanded={mobileMenuOpen}
        >
          <DotsIcon />
        </button>

        {/* Portalled to <body> with fixed positioning: the section list
            scrolls horizontally on phones, which would clip an absolutely
            positioned dropdown. Flips above the button near the bottom. */}
        {mobileMenuOpen &&
          createPortal(
          <div
            ref={popupRef}
            style={{ position: "fixed", top: menuPos?.top ?? -9999, left: menuPos?.left ?? -9999 }}
            className="z-50 w-48 overflow-hidden rounded-2xl border border-lineSecondary bg-white text-left shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {actions.map((action) => (
              <button
                key={action.key}
                type="button"
                className={MENU_ITEM_CLASS}
                disabled={action.disabled}
                onClick={(e) => {
                  action.onClick(e);
                  setMobileMenuOpen(false);
                }}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
            {canManageMutations && (
              <Link href={`${href}/settings`} className={MENU_ITEM_CLASS} onClick={() => setMobileMenuOpen(false)}>
                <DotsIcon />
                {settingsLabel}
              </Link>
            )}
          </div>,
            document.body,
          )}
      </div>

      {modals}
    </div>
  );
}
