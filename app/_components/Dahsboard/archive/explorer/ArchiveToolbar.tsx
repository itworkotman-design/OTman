"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CopyUrlButton } from "@/app/_components/Dahsboard/archive/CopyUrlButton";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import { ROOT_FOLDER_KEY, useArchiveExplorer } from "./ArchiveExplorerContext";
import { ARCHIVE_BASE, parseAddressInput, type AddressCrumb, type ArchiveLocation } from "./location";
import { fitCrumbs } from "./fitCrumbs";
import { ArchiveAddButton } from "./ArchiveAddButton";

// The "…" crumb that stands in for path folders that don't fit.
const ELLIPSIS_KEY = "__hidden-crumbs";
const ELLIPSIS_WIDTH = 28;

// Explorer-style command bar above archive content: "+" New (admins,
// ArchiveAddButton), nav-pane toggle,
// Back/Forward/Up/Refresh, and an address bar whose crumbs each have a ▸
// dropdown of that folder's subfolders. Clicking the empty part of the
// address bar switches it to a text box that takes a display code
// ("53.1F") or a pasted archive link.
export function ArchiveToolbar({
  locale,
  location,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onTogglePane,
  paneOpen,
}: {
  locale: string;
  location: ArchiveLocation;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onTogglePane: () => void;
  paneOpen: boolean;
}) {
  const router = useRouter();
  const explorer = useArchiveExplorer();
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  return (
    <div className="flex h-[52px] items-center gap-1 px-3 lg:px-4">
      <ArchiveAddButton locale={locale} location={location} />
      <ToolbarButton label={paneOpen ? t("Skjul navigasjonsrute", "Hide navigation pane") : t("Vis navigasjonsrute", "Show navigation pane")} onClick={onTogglePane} pressed={paneOpen}>
        <PaneIcon />
      </ToolbarButton>
      <span className="mx-1 h-5 w-px bg-lineSecondary" aria-hidden="true" />
      <ToolbarButton label={t("Tilbake", "Back")} shortcut="Alt+←" onClick={onBack} disabled={!canGoBack}>
        <ArrowIcon direction="left" />
      </ToolbarButton>
      <ToolbarButton label={t("Fremover", "Forward")} shortcut="Alt+→" onClick={onForward} disabled={!canGoForward}>
        <ArrowIcon direction="right" />
      </ToolbarButton>
      <ToolbarButton
        label={t("Opp ett nivå", "Up one level")}
        shortcut="Alt+↑"
        onClick={() => location.upHref && router.push(location.upHref)}
        disabled={!location.upHref}
        className="hidden sm:grid"
      >
        <ArrowIcon direction="up" />
      </ToolbarButton>
      <ToolbarButton label={t("Oppdater", "Refresh")} onClick={() => explorer?.refreshAll()} className="hidden sm:grid">
        <RefreshIcon />
      </ToolbarButton>

      <AddressBar locale={locale} location={location} />
    </div>
  );
}

function AddressBar({ locale, location }: { locale: string; location: ArchiveLocation }) {
  const router = useRouter();
  const pathname = usePathname();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const crumbsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  // Navigating anywhere closes the text box and any open dropdown (reset
  // during render on pathname change, React's "adjust state on prop change").
  const [seenPathname, setSeenPathname] = useState(pathname);
  if (seenPathname !== pathname) {
    setSeenPathname(pathname);
    setEditing(false);
    setOpenMenu(null);
  }

  useEffect(() => {
    if (!openMenu) return;
    function handlePointerDown(event: PointerEvent) {
      if (barRef.current && !barRef.current.contains(event.target as Node)) setOpenMenu(null);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openMenu]);

  // Long paths, Explorer-style (fitCrumbs.ts): first the "Archive" label
  // goes (its icon stays), then the crumbs after it collapse into a "…"
  // menu, keeping the deepest ones. Every crumb — plus an icon-only root,
  // measured last — is measured in an invisible copy of the row
  // (measureRef); a ResizeObserver re-fits whenever the bar or the crumbs
  // change size.
  const measureRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLSpanElement>(null);
  const [fitState, setFitState] = useState({ compactRoot: false, hidden: 0 });
  const crumbsKey = location.crumbs.map((crumb) => `${crumb.key}:${crumb.label}`).join("|");
  useEffect(() => {
    const container = crumbsRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    function fit() {
      if (!container || !measure) return;
      const measured = Array.from(measure.children, (child) => (child as HTMLElement).getBoundingClientRect().width);
      const rootCompactWidth = measured.pop() ?? 0;
      const available = container.clientWidth - (hintRef.current?.getBoundingClientRect().width ?? 0) - 4;
      const next = fitCrumbs(measured, rootCompactWidth, available, ELLIPSIS_WIDTH);
      setFitState((prev) => (prev.compactRoot === next.compactRoot && prev.hidden === next.hidden ? prev : next));
    }
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [crumbsKey, editing]);

  function startEditing() {
    setDraft(location.code ?? "");
    setInvalid(false);
    setEditing(true);
    requestAnimationFrame(() => inputRef.current?.select());
  }

  function submit() {
    const href = parseAddressInput(draft);
    if (!href) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    if (href !== pathname) router.push(href);
  }

  const rootCrumb: AddressCrumb = { key: "root", label: t("Arkiv", "Archive"), href: ARCHIVE_BASE, folderId: ROOT_FOLDER_KEY };
  const crumbs = [rootCrumb, ...location.crumbs];
  // The root always shows (icon-only once compact); the crumbs right after
  // it are the ones that hide. Clamped in case the path got shorter before
  // the observer re-fitted.
  const hidden = Math.min(fitState.hidden, Math.max(0, crumbs.length - 2));
  const hiddenCrumbs = crumbs.slice(1, 1 + hidden);
  const visibleCrumbs = [crumbs[0], ...crumbs.slice(1 + hidden)];

  return (
    <div
      ref={barRef}
      className={`relative ml-1 flex h-9 min-w-0 max-w-[640px] flex-1 items-center rounded-lg border bg-white transition-colors ${
        editing ? (invalid ? "border-red-400" : "border-logoblue") : "border-lineSecondary hover:border-textColorThird/40"
      }`}
    >
      {editing ? (
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
            if (event.key === "Escape") setEditing(false);
          }}
          onBlur={() => setEditing(false)}
          aria-label={t("Adresse (kode, f.eks. 53.1)", "Address (code, e.g. 53.1)")}
          aria-invalid={invalid}
          placeholder={t("Skriv en kode, f.eks. 53.1", "Type a code, e.g. 53.1")}
          // 16px on mobile avoids iOS focus zoom (see ArchiveSearchBar).
          className="h-full w-full min-w-0 rounded-lg bg-transparent px-3 text-base outline-none sm:text-[13px]"
        />
      ) : (
        <>
          <div ref={crumbsRef} className="relative flex min-w-0 flex-1 items-center overflow-hidden pl-1">
            {/* Invisible copy of the full row, only for measuring widths. */}
            <div ref={measureRef} data-crumb-measure inert aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex whitespace-nowrap">
              {crumbs.map((crumb, index) => (
                <Crumb key={crumb.key} crumb={crumb} isFirst={index === 0} isLast={index === crumbs.length - 1} menuOpen={false} onToggleMenu={() => {}} locale={locale} />
              ))}
              {/* Must stay last: the icon-only root (see fit()). */}
              <Crumb crumb={rootCrumb} isFirst compact isLast={crumbs.length === 1} menuOpen={false} onToggleMenu={() => {}} locale={locale} />
            </div>
            {visibleCrumbs.map((crumb, index) => (
              <Fragment key={crumb.key}>
                <Crumb
                  crumb={crumb}
                  isLast={index === visibleCrumbs.length - 1}
                  isFirst={index === 0}
                  compact={index === 0 && fitState.compactRoot}
                  menuOpen={openMenu === crumb.key}
                  onToggleMenu={() => setOpenMenu((current) => (current === crumb.key ? null : crumb.key))}
                  locale={locale}
                />
                {index === 0 && hiddenCrumbs.length > 0 && (
                  <button
                    type="button"
                    data-crumb-key={ELLIPSIS_KEY}
                    onClick={() => setOpenMenu((current) => (current === ELLIPSIS_KEY ? null : ELLIPSIS_KEY))}
                    aria-haspopup="menu"
                    aria-expanded={openMenu === ELLIPSIS_KEY}
                    aria-label={t("Vis skjulte mapper i stien", "Show hidden folders in the path")}
                    title={hiddenCrumbs.map((crumb) => crumb.label).join(" › ")}
                    className={`grid h-7 shrink-0 place-items-center rounded px-1 text-[13px] text-textColorThird hover:bg-linePrimary hover:text-textcolor ${
                      openMenu === ELLIPSIS_KEY ? "bg-linePrimary text-textcolor" : ""
                    }`}
                    style={{ width: ELLIPSIS_WIDTH }}
                  >
                    …
                  </button>
                )}
              </Fragment>
            ))}
            {location.hint && (
              <span ref={hintRef} className="ml-1 shrink-0 whitespace-nowrap text-xs text-textColorThird">
                {location.hint}
              </span>
            )}
          </div>
          {/* The empty stretch of the bar switches to typed-address mode. */}
          <button
            type="button"
            onClick={startEditing}
            className="h-full min-w-6 shrink-0 grow-0 cursor-text sm:min-w-10"
            aria-label={t("Skriv inn adresse", "Type an address")}
            title={t("Skriv inn en kode", "Type a code")}
          />
          <span className="pr-1">
            <CopyUrlButton locale={locale} />
          </span>
        </>
      )}
      {openMenu === ELLIPSIS_KEY && !editing ? (
        <HiddenCrumbsMenu crumbs={hiddenCrumbs} anchorKey={ELLIPSIS_KEY} barRef={barRef} />
      ) : (
        openMenu &&
        !editing && <CrumbMenu folderKey={crumbs.find((crumb) => crumb.key === openMenu)?.folderId ?? null} locale={locale} anchorKey={openMenu} barRef={barRef} />
      )}
    </div>
  );
}

function Crumb({
  crumb,
  isFirst,
  isLast,
  compact = false,
  menuOpen,
  onToggleMenu,
  locale,
}: {
  crumb: AddressCrumb;
  isFirst: boolean;
  isLast: boolean;
  // Root only: icon without the "Archive" label (it doesn't fit).
  compact?: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  locale: string;
}) {
  const label = (
    <span className={`max-w-[14rem] truncate ${isLast ? "font-medium text-textcolor" : ""}`}>
      {isFirst ? (
        <span className="flex items-center gap-1.5">
          <ArchiveGlyph />
          <span className={compact ? "hidden" : "hidden sm:inline"}>{crumb.label}</span>
        </span>
      ) : (
        crumb.label
      )}
    </span>
  );

  return (
    // The last crumb may shrink (its label truncates) when even it alone
    // doesn't fit; every other visible crumb keeps its full width.
    <span className={`flex items-center text-[13px] text-textColorThird ${isLast ? "min-w-0 shrink" : "shrink-0"}`} data-crumb-key={crumb.key}>
      {crumb.href ? (
        <Link href={crumb.href} className="flex h-7 min-w-0 items-center rounded px-1.5 hover:bg-linePrimary hover:text-textcolor" title={crumb.label}>
          {label}
        </Link>
      ) : (
        <span className="flex h-7 min-w-0 items-center px-1.5">{label}</span>
      )}
      {crumb.folderId ? (
        <button
          type="button"
          onClick={onToggleMenu}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={locale === "nb" ? `Undermapper i ${crumb.label}` : `Subfolders of ${crumb.label}`}
          className={`grid h-7 w-5 place-items-center rounded hover:bg-linePrimary hover:text-textcolor ${menuOpen ? "bg-linePrimary text-textcolor" : ""}`}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className={`h-3 w-3 transition-transform ${menuOpen ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 3.5 10.5 8 6 12.5" />
          </svg>
        </button>
      ) : (
        !isLast && <span className="px-0.5 text-textColorThird/70">›</span>
      )}
    </span>
  );
}

function CrumbMenu({
  folderKey,
  locale,
  anchorKey,
  barRef,
}: {
  folderKey: string | null;
  locale: string;
  anchorKey: string;
  barRef: RefObject<HTMLDivElement | null>;
}) {
  const explorer = useArchiveExplorer();
  const entry = folderKey ? explorer?.children[folderKey] : undefined;
  const loadChildren = explorer?.loadChildren;
  const [left, setLeft] = useState(0);
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  useEffect(() => {
    if (folderKey) void loadChildren?.(folderKey);
  }, [folderKey, loadChildren]);

  useLayoutEffect(() => {
    const bar = barRef.current;
    // Skip the invisible measuring copy of the row (it has the same keys).
    const anchor = bar?.querySelector<HTMLElement>(`[data-crumb-key="${CSS.escape(anchorKey)}"]:not([data-crumb-measure] *)`);
    if (!bar || !anchor) return;
    const barRect = bar.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    setLeft(Math.max(0, Math.min(anchorRect.right - barRect.left - 24, barRect.width - 256)));
  }, [anchorKey, barRef]);

  return (
    <div role="menu" className="absolute top-[calc(100%+4px)] z-30 max-h-80 w-64 overflow-y-auto rounded-lg border border-lineSecondary bg-white py-1 shadow-lg" style={{ left }}>
      {!entry || (entry.status === "loading" && entry.folders.length === 0) ? (
        <MenuMessage>{t("Laster...", "Loading...")}</MenuMessage>
      ) : entry.status === "error" ? (
        <MenuMessage>{t("Kunne ikke laste", "Couldn't load")}</MenuMessage>
      ) : entry.folders.length === 0 ? (
        <MenuMessage>{t("Ingen undermapper", "No subfolders")}</MenuMessage>
      ) : (
        entry.folders.map((folder) => (
          <Link
            key={folder.id}
            role="menuitem"
            href={`${ARCHIVE_BASE}/${codeToUrlPath(folder.code)}`}
            className="flex items-center gap-2 px-3 py-1.5 text-[13px] text-textcolor hover:bg-linePrimary"
            title={`${folder.code} · ${folder.name}`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 text-logoblue" fill="currentColor">
              <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.88a2 2 0 0 1 1.42.59L12.2 6H18.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
            </svg>
            <span className="truncate">{folder.name}</span>
          </Link>
        ))
      )}
    </div>
  );
}

// The "…" crumb's dropdown: the folders hidden from the path, in order,
// each a link (like Explorer's overflow chevron).
function HiddenCrumbsMenu({ crumbs, anchorKey, barRef }: { crumbs: AddressCrumb[]; anchorKey: string; barRef: RefObject<HTMLDivElement | null> }) {
  const [left, setLeft] = useState(0);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const anchor = bar?.querySelector<HTMLElement>(`[data-crumb-key="${CSS.escape(anchorKey)}"]:not([data-crumb-measure] *)`);
    if (!bar || !anchor) return;
    const barRect = bar.getBoundingClientRect();
    setLeft(Math.max(0, Math.min(anchor.getBoundingClientRect().left - barRect.left, barRect.width - 256)));
  }, [anchorKey, barRef]);

  return (
    <div role="menu" className="absolute top-[calc(100%+4px)] z-30 max-h-80 w-64 overflow-y-auto rounded-lg border border-lineSecondary bg-white py-1 shadow-lg" style={{ left }}>
      {crumbs.map((crumb) =>
        crumb.href ? (
          <Link
            key={crumb.key}
            role="menuitem"
            href={crumb.href}
            className="flex items-center gap-2 px-3 py-1.5 text-[13px] text-textcolor hover:bg-linePrimary"
            title={crumb.label}
          >
            <FolderGlyph />
            <span className="truncate">{crumb.label}</span>
          </Link>
        ) : (
          <div key={crumb.key} className="flex items-center gap-2 px-3 py-1.5 text-[13px] text-textColorThird">
            <FolderGlyph />
            <span className="truncate">{crumb.label}</span>
          </div>
        ),
      )}
    </div>
  );
}

function FolderGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 text-logoblue" fill="currentColor">
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.88a2 2 0 0 1 1.42.59L12.2 6H18.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
    </svg>
  );
}

function MenuMessage({ children }: { children: ReactNode }) {
  return <div className="px-3 py-1.5 text-xs italic text-textColorThird">{children}</div>;
}

function ToolbarButton({
  label,
  shortcut,
  onClick,
  disabled = false,
  pressed,
  className = "grid",
  children,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      className={`${className} h-8 w-8 shrink-0 place-items-center rounded-md text-textcolor transition-colors hover:bg-linePrimary active:scale-95 disabled:pointer-events-none disabled:text-textColorThird/40`}
    >
      {children}
    </button>
  );
}

function ArrowIcon({ direction }: { direction: "left" | "right" | "up" }) {
  const rotate = direction === "left" ? "rotate-180" : direction === "up" ? "-rotate-90" : "";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 ${rotate}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11a8 8 0 1 0-2.34 5.66M20 5v6h-6" />
    </svg>
  );
}

function PaneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16M5.5 8h1.5M5.5 11h1.5" />
    </svg>
  );
}

function ArchiveGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 text-logoblue" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </svg>
  );
}
