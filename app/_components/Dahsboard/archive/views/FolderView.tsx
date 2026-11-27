import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { useUserLanguage } from "@/lib/users/language";
import { getModuleAccess } from "@/lib/users/access";
import { AddEntityModal } from "@/app/_components/Dahsboard/archive/AddEntityModal";
import { ArchiveSearchBar } from "@/app/_components/Dahsboard/archive/ArchiveSearchBar";
import { useArchiveContentsChanged, useArchiveLocation, useArchivePinChanges, useSeedArchiveTree } from "@/app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext";
import { applyPinChange } from "@/app/_components/Dahsboard/archive/explorer/pins";
import { mainListDragEntry, mainListDropTarget } from "@/app/_components/Dahsboard/archive/explorer/dragDrop";
import { buildCodeLocation, buildSharedLocation } from "@/app/_components/Dahsboard/archive/explorer/location";
import { EntityPill, PillFieldsHeader, type EntityPillMode, type PillField, type PillHeaderField } from "@/app/_components/Dahsboard/archive/EntityPill";
import { SettingsIcon, settingsIconButtonClass } from "@/app/_components/Dahsboard/archive/SettingsIcon";
import { EntityCodeLine } from "@/app/_components/Dahsboard/archive/EntityCodeLine";
import {
  codeToUrlPath,
  formatLastModified,
  groupMixedBySection,
  pillFieldLabel,
} from "@/app/_components/Dahsboard/archive/types";
import type { ArchiveFolderSummary, ArchiveItemSummary, ArchiveSectionSummary } from "@/app/_components/Dahsboard/archive/types";

// The raw GET /api/archive/folders/:id response spreads the package's full
// ArchiveFolder (which includes parentFolderId), but ArchiveFolderSummary
// only lists the fields the normal browsing view otherwise needs — widened
// here since "sharedId" mode's best-effort "Located in" lookup needs it.
type ArchiveFolderDetail = ArchiveFolderSummary & { parentFolderId?: string | null };
type ArchiveItemRow = ArchiveItemSummary;
type ArchiveChildFolderRow = ArchiveFolderSummary;

type ArchiveFolderPathEntry =
  | { hidden: false; folderId: string; name: string | null }
  | { hidden: true };

// Normal browsing arrives via the code-path route ({kind:"code"}) and every
// link (breadcrumb, settings, child rows) is built from `codePath`, which
// only resolves if the viewer has `view` on every ancestor along the way.
// The "Shared with me" entry point ({kind:"sharedId"}) instead reaches a
// folder the viewer has a DIRECT grant on with no such ancestor access —
// see lib/docArchive/sharedWithMe.ts — so it can't reuse code-path links at
// all: rendering the real breadcrumb or settings href would either 403 or
// (worse) leak clickable links into folders the viewer can't open. In this
// mode the breadcrumb collapses to a static, non-interactive indicator and
// every link (settings, child rows) is rebuilt id-based under
// /dashboard/archive/shared/... instead of the folder's own absolute code.
type ArchiveLinkMode = { kind: "code" } | { kind: "sharedId" };

// Browsing view: no upload/delete/permissions controls here — those still
// live on this folder's settings page or on an item's own settings page,
// matching the otman-archive prototype's view/settings split. The one
// exception is the admin-only quick-add row at the bottom of the listing
// (see AddEntityModal) — a lighter-weight way to drop a folder/item straight
// into this folder without leaving the page it's normally browsed from.
// `codePath` is this folder's own code (e.g. "1.2F.3F") split on "." — the
// exact URL segments that got us here, used to build every link on this
// page instead of the folder's opaque id. Ignored when `linkMode` is
// "sharedId" (see ArchiveLinkMode above) — pass an empty array in that case.
// Rows only need *an* onPinChanged to offer the pin action; the actual
// update arrives via useArchivePinChanges.
function noopPinChanged() {}

export function FolderView({
  folderId,
  codePath,
  linkMode = { kind: "code" },
}: {
  folderId: string;
  codePath: string[];
  linkMode?: ArchiveLinkMode;
}) {
  const currentUser = useCurrentUser();
  const { locale } = useUserLanguage(currentUser);
  const archiveAccess = currentUser ? getModuleAccess(currentUser, "ARCHIVE") : null;
  const hasAccess = !currentUser || archiveAccess!.enabled;
  const canEdit = archiveAccess?.level === "ADMIN";

  const [folder, setFolder] = useState<ArchiveFolderDetail | null>(null);
  const [items, setItems] = useState<ArchiveItemRow[]>([]);
  const [childFolders, setChildFolders] = useState<ArchiveChildFolderRow[]>([]);
  const [sections, setSections] = useState<ArchiveSectionSummary[]>([]);
  const [folderPath, setFolderPath] = useState<ArchiveFolderPathEntry[]>([]);
  const [locatedInName, setLocatedInName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const seedArchiveTree = useSeedArchiveTree();

  // A pin toggle just flips that row's star — no reload of the listing.
  // Something was dragged into or out of this folder in the tree.
  useArchiveContentsChanged((folderKeys) => {
    if (folderKeys.includes(folderId)) void loadFolderAndItems(true);
  });

  useArchivePinChanges((change) => {
    if (change.kind === "folder") setChildFolders((prev) => applyPinChange(prev, change.id, change.pinned));
    else setItems((prev) => applyPinChange(prev, change.id, change.pinned));
  });

  // Address bar / Up / tree highlight (see explorer/ArchiveExplorerShell).
  // Null while loading or if the path lookup failed — the shell then falls
  // back to a URL-derived location.
  useArchiveLocation(
    loading || !folder || folder.id !== folderId
      ? null
      : linkMode.kind === "sharedId"
        ? buildSharedLocation({ kind: "folder", id: folderId, name: folder.name, locale, locatedInName })
        : folderPath.length > 0
          ? buildCodeLocation({ path: folderPath, codePath, current: { kind: "folder", id: folderId, name: folder.name } })
          : null,
  );

  // `silent` refetches without the "Loading..." state (used after a tree
  // drag & drop changed this folder), so the list just updates in place.
  async function loadFolderAndItems(silent?: boolean) {
    try {
      if (silent !== true) setLoading(true);
      setError("");

      const [folderRes, itemsRes, childrenRes, pathRes, sectionsRes] = await Promise.all([
        fetch(`/api/archive/folders/${folderId}`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/folders/${folderId}/items`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/folders/${folderId}/children`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/folders/${folderId}/path`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/folders/${folderId}/sections`, { credentials: "include", cache: "no-store" }),
      ]);

      const folderData = await folderRes.json().catch(() => null);
      const itemsData = await itemsRes.json().catch(() => null);
      const childrenData = await childrenRes.json().catch(() => null);
      const pathData = await pathRes.json().catch(() => null);
      const sectionsData = await sectionsRes.json().catch(() => null);

      if (!folderRes.ok || !folderData?.ok) {
        setError(folderData?.reason || "Failed to load folder");
        return;
      }

      setFolder(folderData.folder);

      // Best-effort "Located in" hint for the "Shared with me" entry point:
      // only attempted if this caller happens to also have access to the
      // immediate parent — a failure here (403/404, the common case) is
      // swallowed rather than shown as an error, since the parent's name is
      // decorative, not required to view this folder.
      if (linkMode.kind === "sharedId" && folderData.folder?.parentFolderId) {
        fetch(`/api/archive/folders/${folderData.folder.parentFolderId}`, { credentials: "include", cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.ok && data.folder?.name) setLocatedInName(data.folder.name);
          })
          .catch(() => {});
      }

      if (!itemsRes.ok || !itemsData?.ok) {
        setError(itemsData?.reason || "Failed to load items");
        return;
      }

      setItems(itemsData.items ?? []);

      if (childrenRes.ok && childrenData?.ok) {
        setChildFolders(childrenData.folders ?? []);
        // Keep the explorer tree's copy of this folder in sync for free.
        seedArchiveTree?.(folderId, childrenData.folders ?? [], itemsData.items ?? []);
      }

      if (pathRes.ok && pathData?.ok) {
        setFolderPath(pathData.path ?? []);
      }

      if (sectionsRes.ok && sectionsData?.ok) {
        setSections(sectionsData.sections ?? []);
      }
    } catch {
      setError("Failed to load folder");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!currentUser) return;
    if (!hasAccess) return;
    if (!folderId) return;
    void loadFolderAndItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, hasAccess, folderId]);

  if (currentUser && !hasAccess) {
    return (
      <div className="w-full">
        <p className="text-textColorThird">
          {locale === "nb" ? "Du har ikke tilgang til arkivet." : "You do not have access to the archive."}
        </p>
      </div>
    );
  }

  // Status isn't shown or filterable here — this view only ever surfaces
  // active entries; anything else is managed (and made visible again) from
  // the folder's settings page.
  const activeChildFolders = childFolders.filter((childFolder) => childFolder.status === "active");
  const activeItems = items.filter((item) => item.status === "active");
  const sectionGroups = groupMixedBySection(activeChildFolders, activeItems, sections, locale);

  const settingsHref = linkMode.kind === "code" ? `/dashboard/archive/${codePath.join("/")}/settings` : null;

  // Shared by every folder/item row below — see PillFieldsHeader's own doc
  // comment for why it needs the exact same mode (and field set) as the rows
  // it captions.
  const pillMode: EntityPillMode = linkMode.kind === "sharedId" ? "viewer" : canEdit ? "admin" : "viewer";
  // Pins are personal, so every user can pin — except via "Shared with me",
  // where pinned entries would link by code path the viewer may not reach.
  const canPin = linkMode.kind === "code";

  // Admins can drag rows onto a folder in the explorer tree to move them
  // (code-path listings only — see ArchiveLinkMode). The visible path lets
  // the tree block dropping a folder into its own subfolders.
  const visiblePathFolderIds: string[] = [];
  for (const entry of folderPath) {
    if (entry.hidden) break;
    visiblePathFolderIds.push(entry.folderId);
  }
  function rowDragEntry(kind: "folder" | "item", id: string, name: string, isShortcut: boolean) {
    if (!canEdit || linkMode.kind !== "code") return undefined;
    return mainListDragEntry({ kind, id, name, isShortcut, folderId, pathFolderIds: visiblePathFolderIds });
  }
  function rowDropTarget(id: string) {
    if (!canEdit || linkMode.kind !== "code") return undefined;
    return mainListDropTarget({ id, folderId, pathFolderIds: visiblePathFolderIds });
  }
  const headerFields: PillHeaderField[] = [{ key: "entries", label: pillFieldLabel("entries", locale) }];
  if (canEdit) headerFields.push({ key: "users", label: pillFieldLabel("users", locale) });
  headerFields.push({ key: "updated", label: pillFieldLabel("updated", locale) });

  function childHref(kind: "folder" | "item", id: string, code: string): string {
    if (linkMode.kind === "code") return `/dashboard/archive/${codeToUrlPath(code)}`;
    return `/dashboard/archive/shared/${kind}/${id}`;
  }

  // A shortcut's own display row (see lib/docArchive/shortcuts.ts) carries
  // the SOURCE item's real code (for the badge) but must open through its
  // own dedicated shortcut page — not the item's real code path — so its
  // breadcrumb reflects THIS folder, not the item's real one. `id` here is
  // already the shortcut row's own id (never the real item's), per
  // listInjectedShortcuts.
  function itemHref(item: ArchiveItemRow): string {
    if (item.isShortcut) return `/dashboard/archive/shortcut/${item.id}`;
    return childHref("item", item.id, item.code);
  }

  async function handleCreateFolder(name: string, description: string | null, sectionId: string | null) {
    try {
      const res = await fetch("/api/archive/folders", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, parentFolderId: folderId, sectionId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return { ok: false, reason: data?.reason || "Failed to create subfolder" };
      return { ok: true, id: data.folder?.id as string | undefined };
    } catch {
      return { ok: false, reason: "Failed to create subfolder" };
    }
  }

  async function handleCreateItem(name: string, description: string | null, sectionId: string | null) {
    try {
      const res = await fetch(`/api/archive/folders/${folderId}/items`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, sectionId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return { ok: false, reason: data?.reason || "Failed to create item" };
      return { ok: true, id: data.item?.id as string | undefined };
    } catch {
      return { ok: false, reason: "Failed to create item" };
    }
  }

  async function handleCreateSection(name: string) {
    try {
      const res = await fetch(`/api/archive/folders/${folderId}/sections`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.section?.id) {
        return { ok: false, reason: data?.reason || "Failed to create section" };
      }
      return { ok: true, sectionId: data.section.id as string };
    } catch {
      return { ok: false, reason: "Failed to create section" };
    }
  }

  return (
    <div className="w-full">
      {/* Breadcrumb + copy-link now live in the explorer's address bar. */}
      <div className="mb-8 flex w-full flex-col items-center gap-3 text-center">
        {/* Title centred on the page; the settings button sits at the right
            edge (the empty first column balances it). */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
          <span aria-hidden="true" />
          <h1 className="text-xl font-semibold text-logoblue sm:text-2xl lg:text-4xl">
            {loading ? "..." : folder?.name || (locale === "nb" ? "Ukjent mappe" : "Unknown folder")}
          </h1>
          <div className="flex items-center justify-self-end gap-2">
            {canEdit && settingsHref && (
              <Link
                href={settingsHref}
                aria-label={locale === "nb" ? "Innstillinger" : "Settings"}
                title={locale === "nb" ? "Innstillinger" : "Settings"}
                className={settingsIconButtonClass}
              >
                <SettingsIcon />
              </Link>
            )}
          </div>
        </div>
        <EntityCodeLine code={linkMode.kind === "code" && !loading ? codePath.join(".") : null} description={folder?.description ?? null} locale={locale} />

        {/* Desktop searches from the explorer's navigation pane; the pane is
            a drawer on mobile, so the in-page search stays there. */}
        <div className="w-full max-w-[400] lg:hidden">
          <ArchiveSearchBar
            scopeFolderId={folderId}
            locale={locale}
            placeholder={locale === "nb" ? "Søk i denne mappen" : "Search this folder"}
          />
        </div>
      </div>

      {error && (
        <div className="customContainer mb-6 border-red-200! bg-red-50 py-4 px-4 text-sm font-medium text-red-600">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-textColorThird">
          {locale === "nb" ? "Laster..." : "Loading..."}
        </div>
      ) : sectionGroups.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-sm text-textColorThird">
          {locale === "nb" ? "Ingen mapper eller elementer funnet" : "No folders or items found"}
        </div>
      ) : (
        <div className="grid gap-8">
          {sectionGroups.map((group) => (
            <div key={group.id} className="min-w-0 w-full overflow-x-auto">
              <PillFieldsHeader
                kind="folder"
                mode={pillMode}
                locale={locale}
                hasManageActions
                hasPin={canPin}
                fields={headerFields}
                title={group.name}
              />
              <div className="divide-y divide-lineSecondary border-y border-lineSecondary">
                {group.folders.map((childFolder) => {
                  const folderFields: PillField[] = [{ key: "entries", value: childFolder.entryCount }];
                  if (canEdit) folderFields.push({ key: "users", value: childFolder.viewerCount });
                  folderFields.push({ key: "updated", value: formatLastModified(childFolder.updatedAt) });

                  return (
                    <EntityPill
                      key={childFolder.id}
                      kind="folder"
                      id={childFolder.id}
                      name={childFolder.name}
                      description={childFolder.description}
                      status={childFolder.status}
                      conditionFlags={childFolder}
                      href={childHref("folder", childFolder.id, childFolder.code)}
                      locale={locale}
                      code={childFolder.code}
                      mode={pillMode}
                      fields={folderFields}
                      onChanged={loadFolderAndItems}
                      showFavorite={canPin}
                      dragEntry={rowDragEntry("folder", childFolder.id, childFolder.name, false)}
                      dropTarget={rowDropTarget(childFolder.id)}
                      isPinned={childFolder.isPinned}
                      onPinChanged={noopPinChanged}
                    />
                  );
                })}
                {group.items.map((item) => {
                  // Items have no "entries" of their own (leaf nodes, nothing
                  // under them to count) — kept as a blank placeholder rather
                  // than omitted so the column still lines up with folder
                  // rows sharing this same list.
                  const itemFields: PillField[] = [{ key: "entries", value: "" }];
                  if (canEdit) itemFields.push({ key: "users", value: item.viewerCount });
                  itemFields.push({ key: "updated", value: formatLastModified(item.updatedAt) });

                  return (
                    <EntityPill
                      key={item.id}
                      kind="item"
                      id={item.id}
                      name={item.name}
                      description={item.description}
                      status={item.status}
                      conditionFlags={item}
                      href={itemHref(item)}
                      locale={locale}
                      code={item.code}
                      mode={pillMode}
                      fields={itemFields}
                      onChanged={loadFolderAndItems}
                      isShortcut={item.isShortcut}
                      shortcutHere={{ folderId, sectionId: item.sectionId }}
                      showFavorite={canPin}
                      dragEntry={rowDragEntry("item", item.id, item.name, Boolean(item.isShortcut))}
                      isPinned={item.isPinned}
                      onPinChanged={noopPinChanged}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && pillMode === "admin" && (
        <button
          type="button"
          className="mt-6 flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-lineSecondary py-6 text-textColorThird opacity-20 transition hover:border-logoblue hover:bg-linePrimary/40 hover:text-logoblue hover:opacity-100"
          onClick={() => setAddModalOpen(true)}
        >
          <span className="text-3xl font-light leading-none">+</span>
          <span className="text-sm font-medium">{locale === "nb" ? "Legg til" : "Add new"}</span>
        </button>
      )}

      {addModalOpen && (
        <AddEntityModal
          locale={locale}
          sections={sections}
          onClose={() => setAddModalOpen(false)}
          onCreateFolder={handleCreateFolder}
          onCreateItem={handleCreateItem}
          onCreateSection={handleCreateSection}
          onCreated={loadFolderAndItems}
        />
      )}
    </div>
  );
}
