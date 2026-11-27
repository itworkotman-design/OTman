import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { useUserLanguage } from "@/lib/users/language";
import { getModuleAccess } from "@/lib/users/access";
import { ConditionBadge } from "@/app/_components/Dahsboard/archive/ConditionBadge";
import { useArchiveContentsChanged, useArchiveLocation } from "@/app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext";
import { buildCodeLocation, buildSharedLocation } from "@/app/_components/Dahsboard/archive/explorer/location";
import { SettingsIcon, settingsIconButtonClass } from "@/app/_components/Dahsboard/archive/SettingsIcon";
import { EntityCodeLine } from "@/app/_components/Dahsboard/archive/EntityCodeLine";
import { ItemContentSections } from "@/app/_components/Dahsboard/archive/ItemContentSections";
import type { ArchiveContentSectionRow, ArchiveFileRow } from "@/app/_components/Dahsboard/archive/ItemContentSections";
import type { ArchiveItemSummary } from "@/app/_components/Dahsboard/archive/types";
import { ContentSectionPicker } from "@/app/_components/Dahsboard/archive/ContentSectionPicker";
import { ContentSectionList } from "@/app/_components/Dahsboard/archive/ContentSectionList";
import type { ArchiveContentSectionType } from "@prisma/client";

type ArchiveItemDetail = ArchiveItemSummary;

type ArchiveFolderPathEntry =
  | { hidden: false; folderId: string; name: string | null }
  | { hidden: true };

// See the matching comment on FolderView's ArchiveLinkMode — same rationale:
// an item reached via "Shared with me" has no guaranteed ancestor access, so
// its breadcrumb/settings links can't be code-path-based.
type ArchiveLinkMode = { kind: "code" } | { kind: "sharedId" };

// Browsing view of a single item — read-only, except that admins can add a
// section via "+ Add section", which switches the content to the same editor
// the settings page uses (Save / Cancel return here). Upload/delete/restore/
// status-and-date editing all live on this item's settings page instead.
// `codePath` is this item's own code (e.g. "1.2F.3F.5") split on "." — its
// last segment is the item's own number, every segment before that is its
// containing folder's path, one-to-one with `folderPath`'s entries.
export function ItemView({
  folderId,
  itemId,
  codePath,
  linkMode = { kind: "code" },
}: {
  folderId: string;
  itemId: string;
  codePath: string[];
  linkMode?: ArchiveLinkMode;
}) {
  const currentUser = useCurrentUser();
  const { locale } = useUserLanguage(currentUser);
  const archiveAccess = currentUser ? getModuleAccess(currentUser, "ARCHIVE") : null;
  const hasAccess = !currentUser || archiveAccess!.enabled;
  const canEdit = archiveAccess?.level === "ADMIN";
  const [sectionPickerOpen, setSectionPickerOpen] = useState(false);
  // Inline edit mode — see the ContentSectionList render below.
  const [editing, setEditing] = useState<{ addSection: ArchiveContentSectionType | null } | null>(null);

  const [item, setItem] = useState<ArchiveItemDetail | null>(null);
  const [sections, setSections] = useState<ArchiveContentSectionRow[]>([]);
  const [files, setFiles] = useState<ArchiveFileRow[]>([]);
  const [folderPath, setFolderPath] = useState<ArchiveFolderPathEntry[]>([]);
  const [locatedInName, setLocatedInName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Address bar / Up / tree highlight — see FolderView's matching call.
  useArchiveLocation(
    loading || !item || item.id !== itemId
      ? null
      : linkMode.kind === "sharedId"
        ? buildSharedLocation({ kind: "item", id: itemId, name: item.name, locale, locatedInName, folderId })
        : folderPath.length > 0
          ? buildCodeLocation({ path: folderPath, codePath, current: { kind: "item", id: itemId, name: item.name } })
          : null,
  );

  // Something changed this item from the explorer tree (e.g. renamed via its
  // ⋯ menu) — refetch quietly, without the "Loading..." state.
  useArchiveContentsChanged((keys) => {
    if (keys.includes(itemId) || keys.includes(folderId)) void loadItem(true);
  });

  async function loadItem(silent?: boolean) {
    try {
      if (silent !== true) setLoading(true);
      setError("");

      const [itemRes, sectionsRes, filesRes, pathRes] = await Promise.all([
        fetch(`/api/archive/items/${itemId}`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/items/${itemId}/content-sections`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/items/${itemId}/files`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/archive/folders/${folderId}/path`, { credentials: "include", cache: "no-store" }),
      ]);

      const itemData = await itemRes.json().catch(() => null);
      const sectionsData = await sectionsRes.json().catch(() => null);
      const filesData = await filesRes.json().catch(() => null);
      const pathData = await pathRes.json().catch(() => null);

      if (!itemRes.ok || !itemData?.ok) {
        setError(itemData?.reason || "Failed to load item");
        return;
      }

      setItem(itemData.item);

      // Best-effort "Located in" hint for the "Shared with me" entry point —
      // see the matching comment in FolderView.tsx.
      if (linkMode.kind === "sharedId") {
        fetch(`/api/archive/folders/${folderId}`, { credentials: "include", cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.ok && data.folder?.name) setLocatedInName(data.folder.name);
          })
          .catch(() => {});
      }

      if (sectionsRes.ok && sectionsData?.ok) {
        setSections(sectionsData.sections ?? []);
      }

      if (filesRes.ok && filesData?.ok) {
        setFiles(filesData.files ?? []);
      }

      if (pathRes.ok && pathData?.ok) {
        setFolderPath(pathData.path ?? []);
      }
    } catch {
      setError("Failed to load item");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!currentUser) return;
    if (!hasAccess) return;
    if (!itemId) return;
    void loadItem();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, hasAccess, folderId, itemId]);

  if (currentUser && !hasAccess) {
    return (
      <div className="w-full">
        <p className="text-textColorThird">
          {locale === "nb" ? "Du har ikke tilgang til arkivet." : "You do not have access to the archive."}
        </p>
      </div>
    );
  }

  const settingsHref = linkMode.kind === "code" ? `/dashboard/archive/${codePath.join("/")}/settings` : null;

  return (
    <div className="w-full">
      {/* Breadcrumb + copy-link now live in the explorer's address bar. */}
      <div className="mb-8 flex w-full flex-col items-center gap-3 text-center">
        {/* Title centred on the page; the edit/settings buttons sit at the
            right edge (the empty first column balances them). */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
          <span aria-hidden="true" />
          <h1 className="flex items-center gap-3 text-2xl font-semibold text-logoblue lg:text-4xl">
            {loading ? "..." : item?.name || (locale === "nb" ? "Ukjent element" : "Unknown item")}
            {item && <ConditionBadge flags={item} locale={locale} />}
          </h1>
          <div className="flex items-center justify-self-end gap-2">
          {canEdit && settingsHref && !editing && !loading && !error && (
            <button
              type="button"
              onClick={() => setEditing({ addSection: null })}
              aria-label={locale === "nb" ? "Rediger innhold" : "Edit content"}
              title={locale === "nb" ? "Rediger innhold" : "Edit content"}
              className={settingsIconButtonClass}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3z" />
                <path d="m13.5 7.5 3 3" />
              </svg>
            </button>
          )}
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
        <EntityCodeLine code={linkMode.kind === "code" && !loading ? codePath.join(".") : null} description={item?.description ?? null} locale={locale} />

      </div>

      {error && (
        <div className="customContainer mb-6 border-red-200! bg-red-50 py-4 px-4 text-sm font-medium text-red-600">
          {error}
        </div>
      )}

      {/* Edit mode (admins): adding a section swaps the read-only view for
          the same editor the settings page uses, with the new section added
          at the bottom. Save or Cancel returns to the read view. */}
      {!loading && !error && editing ? (
        <ContentSectionList
          itemId={itemId}
          locale={locale}
          initialAddSection={editing.addSection}
          onCancel={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void loadItem(true);
          }}
        />
      ) : (
        !loading && !error && <ItemContentSections sections={sections} files={files} locale={locale} />
      )}

      {/* Admin quick-add, like FolderView's "+ Add new". */}
      {!loading && !error && canEdit && settingsHref && !editing && (
        <button
          type="button"
          className="mt-6 flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-lineSecondary py-6 text-textColorThird opacity-20 transition hover:border-logoblue hover:bg-linePrimary/40 hover:text-logoblue hover:opacity-100"
          onClick={() => setSectionPickerOpen(true)}
        >
          <span className="text-3xl font-light leading-none">+</span>
          <span className="text-sm font-medium">{locale === "nb" ? "Legg til seksjon" : "Add section"}</span>
        </button>
      )}

      {sectionPickerOpen && (
        <ContentSectionPicker
          locale={locale}
          onPick={(type) => setEditing({ addSection: type })}
          onClose={() => setSectionPickerOpen(false)}
        />
      )}
    </div>
  );
}
