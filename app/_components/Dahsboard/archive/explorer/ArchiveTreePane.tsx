"use client";

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArchiveSearchBar } from "@/app/_components/Dahsboard/archive/ArchiveSearchBar";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import type { ArchiveFolderSummary, ArchiveItemSummary } from "@/app/_components/Dahsboard/archive/types";
import { ARCHIVE_CONTENTS_CHANGED_EVENT, ARCHIVE_PINS_CHANGED_EVENT, ROOT_FOLDER_KEY, useArchiveExplorer } from "./ArchiveExplorerContext";
import { autoScrollOnDrag, useTreeDnd } from "./ArchiveTreeDnd";
import { parentFolderKeyFromTreeKey, type DraggedEntry } from "./dragDrop";
import { TreeRootMenu, TreeRowMenu } from "./TreeRowMenu";
import { ARCHIVE_BASE, treeExpansionKeys, type ArchiveLocation } from "./location";

// Windows Explorer-style navigation pane for the archive: Quick access
// (pinned), the archive's own folder tree (folders AND items, loaded lazily
// one level per expand), Shared with me, and Recoverable (admins only).
// Expanded state lives in ArchiveExplorerContext so it survives navigation
// and is shared between the desktop pane and the mobile drawer.

type LinkMode = "code" | "shared";

const INDENT_PX = 14;

function folderHref(folder: ArchiveFolderSummary, mode: LinkMode) {
  return mode === "code" ? `${ARCHIVE_BASE}/${codeToUrlPath(folder.code)}` : `${ARCHIVE_BASE}/shared/folder/${folder.id}`;
}

function itemHref(item: ArchiveItemSummary, mode: LinkMode) {
  if (item.isShortcut) return `${ARCHIVE_BASE}/shortcut/${item.id}`;
  return mode === "code" ? `${ARCHIVE_BASE}/${codeToUrlPath(item.code)}` : `${ARCHIVE_BASE}/shared/item/${item.id}`;
}

// The tree highlights the node for the page you're on; a settings page
// highlights the entity it belongs to.
function activeHrefFor(pathname: string) {
  return pathname.endsWith("/settings") ? pathname.slice(0, -"/settings".length) : pathname;
}

export function ArchiveTreePane({
  locale,
  location,
  isArchiveAdmin,
}: {
  locale: string;
  location: ArchiveLocation;
  isArchiveAdmin: boolean;
}) {
  const explorer = useArchiveExplorer();
  const pathname = usePathname();
  const activeHref = activeHrefFor(pathname);
  const treeRef = useRef<HTMLDivElement>(null);

  const [pinned, setPinned] = useState<{
    status: "loading" | "loaded" | "error";
    folders: ArchiveFolderSummary[];
    items: ArchiveItemSummary[];
  }>({
    status: "loading",
    folders: [],
    items: [],
  });
  const [shared, setShared] = useState<{
    status: "idle" | "loading" | "loaded" | "error";
    folders: ArchiveFolderSummary[];
    items: ArchiveItemSummary[];
  }>({
    status: "idle",
    folders: [],
    items: [],
  });

  const expandKeys = explorer?.expandKeys;
  const refreshVersion = explorer?.refreshVersion ?? 0;
  const sharedExpanded = explorer?.expanded.has("shared") ?? false;
  const expandIdsKey = location.expandFolderIds.join("/");

  // Auto-expand the tree down to the open folder (Explorer's "expand to open
  // folder").
  useEffect(() => {
    if (!expandKeys || !expandIdsKey) return;
    expandKeys(treeExpansionKeys("archive", expandIdsKey.split("/")));
  }, [expandKeys, expandIdsKey]);

  // Keep the highlighted node in view.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      treeRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeHref, explorer?.children]);

  useEffect(() => {
    let cancelled = false;

    async function loadPinned() {
      try {
        const [foldersRes, itemsRes] = await Promise.all([
          fetch("/api/archive/pinned-folders", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/archive/pinned-items", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);
        const foldersData = await foldersRes.json().catch(() => null);
        const itemsData = await itemsRes.json().catch(() => null);
        if (cancelled) return;
        setPinned({
          status: "loaded",
          folders: foldersRes.ok && foldersData?.ok ? (foldersData.folders ?? []) : [],
          items: itemsRes.ok && itemsData?.ok ? (itemsData.items ?? []) : [],
        });
      } catch {
        if (!cancelled) setPinned({ status: "error", folders: [], items: [] });
      }
    }

    void loadPinned();
    const onPinsChanged = () => void loadPinned();
    window.addEventListener(ARCHIVE_PINS_CHANGED_EVENT, onPinsChanged);
    // A move changes codes/places of pinned entries too.
    window.addEventListener(ARCHIVE_CONTENTS_CHANGED_EVENT, onPinsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(ARCHIVE_PINS_CHANGED_EVENT, onPinsChanged);
      window.removeEventListener(ARCHIVE_CONTENTS_CHANGED_EVENT, onPinsChanged);
    };
  }, [refreshVersion]);

  // "Shared with me" re-checks every grant server-side, so it only loads once
  // that node is actually opened.
  useEffect(() => {
    if (!sharedExpanded) return;
    let cancelled = false;

    fetch("/api/archive/shared-with-me", {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data?.ok) {
          setShared({ status: "error", folders: [], items: [] });
          return;
        }
        setShared({
          status: "loaded",
          folders: data.folders ?? [],
          items: data.items ?? [],
        });
      })
      .catch(() => {
        if (!cancelled) setShared({ status: "error", folders: [], items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [sharedExpanded, refreshVersion]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!explorer) return;
    const rows = Array.from(treeRef.current?.querySelectorAll<HTMLElement>("[data-tree-row]") ?? []);
    const current = document.activeElement as HTMLElement | null;
    const index = current ? rows.indexOf(current) : -1;
    if (index === -1) return;

    const key = current!.dataset.treeKey ?? "";
    const expandable = current!.dataset.expandable === "true";
    const isOpen = explorer.expanded.has(key);

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        rows[Math.min(index + 1, rows.length - 1)]?.focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        rows[Math.max(index - 1, 0)]?.focus();
        break;
      case "Home":
        event.preventDefault();
        rows[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        rows.at(-1)?.focus();
        break;
      case "ArrowRight":
        event.preventDefault();
        if (expandable && !isOpen) explorer.setExpanded(key, true);
        else if (expandable) rows[index + 1]?.focus();
        break;
      case "ArrowLeft": {
        event.preventDefault();
        if (expandable && isOpen) {
          explorer.setExpanded(key, false);
          break;
        }
        const parentKey = key.includes("/") ? key.slice(0, key.lastIndexOf("/")) : null;
        if (parentKey) rows.find((row) => row.dataset.treeKey === parentKey)?.focus();
        break;
      }
    }
  }

  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative z-10 flex h-[53px] shrink-0 items-center border-b border-lineSecondary px-2">
        <ArchiveSearchBar
          scopeFolderId={location.folderId}
          locale={locale}
          compact
          dropdownClassName="left-0 w-[min(28rem,calc(100vw-2rem))]"
          placeholder={location.folderId ? t("Søk i denne mappen", "Search this folder") : t("Søk i arkivet", "Search archive")}
        />
      </div>

      <div
        ref={treeRef}
        role="tree"
        aria-label={t("Arkivnavigasjon", "Archive navigation")}
        onKeyDown={handleKeyDown}
        onDragOver={(event) => autoScrollOnDrag(event.currentTarget, event.clientY)}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-2 text-[13px]"
      >
        <TreeRow
          treeKey="quick"
          depth={0}
          label={t("Hurtigtilgang", "Quick access")}
          icon={<StarIcon />}
          expandable
          activeHref={activeHref}
          bold
        >
          {pinned.status === "loading" ? (
            <TreeMessage depth={1}>{t("Laster...", "Loading...")}</TreeMessage>
          ) : pinned.status === "error" ? (
            <TreeMessage depth={1}>{t("Kunne ikke laste", "Couldn't load")}</TreeMessage>
          ) : pinned.folders.length === 0 && pinned.items.length === 0 ? (
            <TreeMessage depth={1}>{t("Ingen festede", "Nothing pinned")}</TreeMessage>
          ) : (
            <>
              {pinned.folders.map((folder) => (
                <FolderNode
                  key={folder.id}
                  folder={folder}
                  parentKey="quick"
                  depth={1}
                  mode="code"
                  activeHref={activeHref}
                  locale={locale}
                />
              ))}
              {pinned.items.map((item) => (
                <ItemNode key={item.id} item={item} parentKey="quick" depth={1} mode="code" activeHref={activeHref} locale={locale} />
              ))}
            </>
          )}
        </TreeRow>

        <div className="my-1.5" />

        <TreeRow
          treeKey="archive"
          depth={0}
          label={t("Arkiv", "Archive")}
          href={ARCHIVE_BASE}
          icon={<ArchiveBoxIcon />}
          expandable
          activeHref={activeHref}
          bold
          menu={<TreeRootMenu locale={locale} treeKey="archive" />}
        >
          <FolderChildrenList
            folderKey={ROOT_FOLDER_KEY}
            parentKey="archive"
            depth={1}
            mode="code"
            activeHref={activeHref}
            locale={locale}
          />
        </TreeRow>

        <div className="my-1.5" />

        <TreeRow
          treeKey="shared"
          depth={0}
          label={t("Delt med meg", "Shared with me")}
          href={`${ARCHIVE_BASE}/shared`}
          icon={<SharedIcon />}
          expandable
          activeHref={activeHref}
          bold
        >
          {shared.status === "loading" || shared.status === "idle" ? (
            <TreeMessage depth={1}>{t("Laster...", "Loading...")}</TreeMessage>
          ) : shared.status === "error" ? (
            <TreeMessage depth={1}>{t("Kunne ikke laste", "Couldn't load")}</TreeMessage>
          ) : shared.folders.length === 0 && shared.items.length === 0 ? (
            <TreeMessage depth={1}>{t("Ingenting delt med deg", "Nothing shared with you")}</TreeMessage>
          ) : (
            <>
              {shared.folders.map((folder) => (
                <FolderNode
                  key={folder.id}
                  folder={folder}
                  parentKey="shared"
                  depth={1}
                  mode="shared"
                  activeHref={activeHref}
                  locale={locale}
                />
              ))}
              {shared.items.map((item) => (
                <ItemNode key={item.id} item={item} parentKey="shared" depth={1} mode="shared" activeHref={activeHref} locale={locale} />
              ))}
            </>
          )}
        </TreeRow>

        {isArchiveAdmin && (
          <>
            <div className="my-1.5" />
            <TreeRow
              treeKey="people"
              depth={0}
              label={t("Personer", "People")}
              href={`${ARCHIVE_BASE}/people`}
              icon={<PeopleIcon />}
              activeHref={activeHref}
              bold
            />
            <TreeRow
              treeKey="recoverable"
              depth={0}
              label={t("Gjenopprettbare", "Recoverable")}
              href={`${ARCHIVE_BASE}/recoverable`}
              icon={<TrashIcon />}
              activeHref={activeHref}
              bold
            />
          </>
        )}
      </div>
    </div>
  );
}

function FolderChildrenList({
  folderKey,
  parentKey,
  depth,
  mode,
  activeHref,
  locale,
}: {
  folderKey: string;
  parentKey: string;
  depth: number;
  mode: LinkMode;
  activeHref: string;
  locale: string;
}) {
  const explorer = useArchiveExplorer();
  const entry = explorer?.children[folderKey];
  const loadChildren = explorer?.loadChildren;
  const needsLoad = !entry;

  useEffect(() => {
    if (needsLoad) void loadChildren?.(folderKey);
  }, [needsLoad, loadChildren, folderKey]);

  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  if (!entry || (entry.status === "loading" && entry.folders.length === 0 && entry.items.length === 0)) {
    return <TreeMessage depth={depth}>{t("Laster...", "Loading...")}</TreeMessage>;
  }
  if (entry.status === "error") {
    return (
      <TreeMessage depth={depth}>
        <button type="button" className="hover:underline" onClick={() => loadChildren?.(folderKey, { force: true })}>
          {t("Kunne ikke laste – prøv igjen", "Couldn't load – retry")}
        </button>
      </TreeMessage>
    );
  }
  if (entry.folders.length === 0 && entry.items.length === 0) {
    return <TreeMessage depth={depth}>{t("Tom", "Empty")}</TreeMessage>;
  }

  return (
    <>
      {entry.folders.map((folder) => (
        <FolderNode
          key={folder.id}
          folder={folder}
          parentKey={parentKey}
          depth={depth}
          mode={mode}
          activeHref={activeHref}
          locale={locale}
        />
      ))}
      {entry.items.map((item) => (
        <ItemNode key={item.id} item={item} parentKey={parentKey} depth={depth} mode={mode} activeHref={activeHref} locale={locale} />
      ))}
    </>
  );
}

function FolderNode({
  folder,
  parentKey,
  depth,
  mode,
  activeHref,
  locale,
}: {
  folder: ArchiveFolderSummary;
  parentKey: string;
  depth: number;
  mode: LinkMode;
  activeHref: string;
  locale: string;
}) {
  const explorer = useArchiveExplorer();
  const treeKey = `${parentKey}/${folder.id}`;
  const loaded = explorer?.children[folder.id];
  // Before loading, trust the server's entry count; afterwards, what we got.
  const hasChildren = loaded?.status === "loaded" ? loaded.folders.length + loaded.items.length > 0 : folder.entryCount > 0;
  // Drag & drop only in the real (code-path) tree — shared entries may sit
  // under folders the viewer can't see.
  const movable = mode === "code";

  return (
    <TreeRow
      treeKey={treeKey}
      depth={depth}
      label={folder.name}
      title={`${folder.code} · ${folder.name}`}
      href={folderHref(folder, mode)}
      icon={<FolderIcon open={explorer?.expanded.has(treeKey) ?? false} />}
      expandable={hasChildren}
      activeHref={activeHref}
      dragEntry={
        movable
          ? {
              kind: "folder",
              id: folder.id,
              name: folder.name,
              treeKey,
              parentFolderId: parentFolderKeyFromTreeKey(treeKey),
            }
          : undefined
      }
      dropFolderId={movable ? folder.id : undefined}
      menu={
        <TreeRowMenu
          kind="folder"
          id={folder.id}
          name={folder.name}
          href={folderHref(folder, mode)}
          code={folder.code}
          locale={locale}
          isPinned={folder.isPinned}
          isShortcut={false}
          sharedMode={mode === "shared"}
          treeKey={treeKey}
        />
      }
    >
      <FolderChildrenList folderKey={folder.id} parentKey={treeKey} depth={depth + 1} mode={mode} activeHref={activeHref} locale={locale} />
    </TreeRow>
  );
}

function ItemNode({
  item,
  parentKey,
  depth,
  mode,
  activeHref,
  locale,
}: {
  item: ArchiveItemSummary;
  parentKey: string;
  depth: number;
  mode: LinkMode;
  activeHref: string;
  locale: string;
}) {
  const treeKey = `${parentKey}/item-${item.id}`;
  // A shortcut row's id is the shortcut's own id, so dragging it moves the
  // shortcut, never its source item. Shared-mode rows aren't movable.
  const movable = mode === "code";

  return (
    <TreeRow
      treeKey={treeKey}
      depth={depth}
      label={item.name}
      title={`${item.code} · ${item.name}`}
      href={itemHref(item, mode)}
      icon={<ItemIcon shortcut={item.isShortcut} />}
      activeHref={activeHref}
      dragEntry={
        movable
          ? {
              kind: item.isShortcut ? "shortcut" : "item",
              id: item.id,
              name: item.name,
              treeKey,
              parentFolderId: item.folderId,
            }
          : undefined
      }
      menu={
        <TreeRowMenu
          kind="item"
          id={item.id}
          name={item.name}
          href={itemHref(item, mode)}
          code={item.code}
          locale={locale}
          isPinned={item.isPinned}
          isShortcut={Boolean(item.isShortcut)}
          folderId={item.isShortcut ? undefined : item.folderId}
          sharedMode={mode === "shared"}
          treeKey={treeKey}
        />
      }
    />
  );
}

function TreeRow({
  treeKey,
  depth,
  label,
  title,
  href,
  icon,
  expandable = false,
  activeHref,
  bold = false,
  dragEntry,
  dropFolderId,
  menu,
  children,
}: {
  treeKey: string;
  depth: number;
  label: string;
  title?: string;
  href?: string;
  icon: ReactNode;
  expandable?: boolean;
  activeHref: string;
  bold?: boolean;
  // Set when this row can be dragged (admins, code-mode rows only).
  dragEntry?: DraggedEntry;
  // Set when this row is a folder that accepts drops.
  dropFolderId?: string;
  // The row's ⋯ actions menu (TreeRowMenu), shown on hover at the right end.
  menu?: ReactNode;
  children?: ReactNode;
}) {
  const explorer = useArchiveExplorer();
  const dnd = useTreeDnd();
  const isOpen = expandable && (explorer?.expanded.has(treeKey) ?? false);
  const isActive = !!href && href === activeHref;
  const isDropTarget = !!dnd && dnd.dropKey === treeKey;
  const isBeingDragged = !!dnd?.dragged && dnd.dragged.treeKey === treeKey;
  const canDrag = !!dnd && !!dragEntry;

  const rowClass = `group flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md pr-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-logoblue/50 ${
    isDropTarget
      ? "bg-logoblue/15 text-logoblue ring-2 ring-logoblue/60"
      : isActive
        ? "bg-logoblue/12 text-logoblue font-medium"
        : "text-textcolor hover:bg-linePrimary"
  } ${bold ? "font-semibold" : ""} ${isBeingDragged ? "opacity-40" : ""} ${menu ? "pr-8" : ""}`;

  const dropProps =
    dnd && dropFolderId
      ? dnd.dropHandlers({
          folderId: dropFolderId,
          treeKey,
          name: label,
          expandable,
          expanded: isOpen,
        })
      : {};

  const dragProps = canDrag
    ? {
        draggable: true,
        onDragStart: (event: DragEvent) => dnd!.startDrag(dragEntry!, event),
        onDragEnd: () => dnd!.endDrag(),
      }
    : {};

  const rowProps = {
    "data-tree-row": true,
    "data-tree-key": treeKey,
    "data-expandable": expandable ? "true" : "false",
    "data-active": isActive ? "true" : "false",
    role: "treeitem",
    "aria-expanded": expandable ? isOpen : undefined,
    "aria-selected": isActive,
    "aria-level": depth + 1,
    title: title ?? label,
  } as const;

  const content = (
    <>
      <span className="grid h-4 w-4 shrink-0 place-items-center">{icon}</span>
      <span className="min-w-0 truncate">{label}</span>
    </>
  );

  return (
    <div role="none">
      <div className="group/row relative flex items-center px-1.5" style={{ paddingLeft: 6 + depth * INDENT_PX }} {...dropProps}>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden={!expandable}
          aria-label={isOpen ? "Collapse" : "Expand"}
          className={`grid h-6 w-5 shrink-0 place-items-center rounded text-textColorThird hover:text-textcolor ${expandable ? "" : "invisible"}`}
          onClick={() => explorer?.setExpanded(treeKey, !isOpen)}
        >
          <ChevronIcon open={isOpen} />
        </button>
        {href ? (
          <Link href={href} className={rowClass} {...rowProps} {...dragProps}>
            {content}
          </Link>
        ) : (
          <button type="button" className={`${rowClass} text-left`} onClick={() => explorer?.setExpanded(treeKey, !isOpen)} {...rowProps}>
            {content}
          </button>
        )}
        {menu && <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center">{menu}</div>}
      </div>
      {isOpen && (
        <div role="group" className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 top-0 w-px bg-lineSecondary"
            style={{ left: 6 + depth * INDENT_PX + 10 + 6 }}
          />
          {children}
        </div>
      )}
    </div>
  );
}

function TreeMessage({ depth, children }: { depth: number; children: ReactNode }) {
  return (
    <div className="flex h-6 items-center truncate text-xs italic text-textColorThird" style={{ paddingLeft: 6 + depth * INDENT_PX + 26 }}>
      {children}
    </div>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`h-3 w-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return open ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 text-logoblue" fill="currentColor">
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.88a2 2 0 0 1 1.42.59L12.2 6H18a2.5 2.5 0 0 1 2.5 2.5V9H7.6a2 2 0 0 0-1.9 1.37L3.4 17.3A2.5 2.5 0 0 1 3 16z" />
      <path d="M6.65 10.7A1 1 0 0 1 7.6 10h14.02a1 1 0 0 1 .95 1.32l-2.13 6.6A3 3 0 0 1 17.58 20H5a1 1 0 0 1-.95-1.32z" opacity={0.75} />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 text-logoblue" fill="currentColor">
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.88a2 2 0 0 1 1.42.59L12.2 6H18.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
    </svg>
  );
}

function ItemIcon({ shortcut }: { shortcut?: boolean }) {
  return (
    <span className="relative inline-grid">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="h-4 w-4 text-textColorThird"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
      </svg>
      {shortcut && (
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 rounded-xs bg-white text-logoblue"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 8 8 4M5 4h3v3" />
        </svg>
      )}
    </span>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 text-amber-500" fill="currentColor">
      <path d="m12 3.2 2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z" />
    </svg>
  );
}

function ArchiveBoxIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 text-logoblue"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </svg>
  );
}

function SharedIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 text-logoblue"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.2A5.5 5.5 0 0 1 20.5 19" />
    </svg>
  );
}

// Two heads: the People page (people in the accounting app linked to their items).
function PeopleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 text-textColorThird"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M21 20a6 6 0 0 0-3.5-5.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 text-textColorThird"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6" />
    </svg>
  );
}
