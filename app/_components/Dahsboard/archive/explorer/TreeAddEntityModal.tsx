"use client";

import { AddEntityModal } from "@/app/_components/Dahsboard/archive/AddEntityModal";
import { IconSvg } from "@/app/_components/Dahsboard/archive/useEntityActions";
import { notifyArchiveContentsChanged, ROOT_FOLDER_KEY, useArchiveExplorer } from "./ArchiveExplorerContext";

// "New folder" / "New item" from the tree's ⋯ menu: the same AddEntityModal
// as FolderView and the archive root page, wired to the same endpoints for
// the folder the menu belongs to (null = archive root, which only takes
// folders). After a create it reloads
// the folder's tree listing, expands its row so the new entry shows, and
// tells the open page to refetch if it's that folder.

export type TreeAddKind = "folder" | "item";

type CreateResult = { ok: boolean; reason?: string; id?: string };

async function postJson(url: string, body: Record<string, unknown>) {
  try {
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok && Boolean(data?.ok), data };
  } catch {
    return { ok: false, data: null };
  }
}

export function TreeAddEntityModal({
  folderId,
  treeKey,
  kind,
  locale,
  onClose,
}: {
  folderId: string | null;
  // The row to expand after a create.
  treeKey: string;
  kind: TreeAddKind;
  locale: string;
  onClose: () => void;
}) {
  const explorer = useArchiveExplorer();
  async function createFolder(name: string, description: string | null): Promise<CreateResult> {
    const { ok, data } = await postJson("/api/archive/folders", { name, description, parentFolderId: folderId ?? undefined });
    if (!ok) return { ok: false, reason: data?.reason || "Failed to create folder" };
    return { ok: true, id: data.folder?.id as string | undefined };
  }

  async function createItem(name: string, description: string | null): Promise<CreateResult> {
    const { ok, data } = await postJson(`/api/archive/folders/${folderId}/items`, { name, description });
    if (!ok) return { ok: false, reason: data?.reason || "Failed to create item" };
    return { ok: true, id: data.item?.id as string | undefined };
  }

  function handleCreated() {
    const key = folderId ?? ROOT_FOLDER_KEY;
    void explorer?.loadChildren(key, { force: true });
    explorer?.setExpanded(treeKey, true);
    notifyArchiveContentsChanged([key]);
  }

  return (
    <AddEntityModal
      locale={locale}
      initialKind={kind}
      onClose={onClose}
      onCreateFolder={createFolder}
      onCreateItem={folderId ? createItem : undefined}
      onCreated={handleCreated}
    />
  );
}

export function FolderPlusIcon() {
  return (
    <IconSvg>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 10.5v5M9.5 13h5" />
    </IconSvg>
  );
}

export function FilePlusIcon() {
  return (
    <IconSvg>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M12 11.5v6M9 14.5h6" />
    </IconSvg>
  );
}
