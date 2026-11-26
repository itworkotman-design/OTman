// "Shared with me" is for content the user CAN'T reach by browsing down from
// the archive root (an ancestor is hidden from them) — see sharedWithMe.ts.
// Anything they can already browse to is left out, even when it also has a
// direct grant for them: it's already in their archive tree, so listing it
// again under "Shared with me" is just noise.

type FolderPathEntry = { hidden: false; folderId: string; name: string | null } | { hidden: true };

// A folder is reachable by browsing when its whole path (root first, ending
// with the folder itself — GET /api/archive/folders/:id/path) is visible to
// the user. A path that couldn't be resolved counts as not reachable.
export function isReachableByBrowsing(path: FolderPathEntry[] | null): boolean {
  return !!path && path.length > 0 && path.every((entry) => !entry.hidden);
}

// Drops folders whose PARENT, and items whose FOLDER, the user can already
// browse to. `getPath` resolves a folder's path as the user sees it (null on
// failure / no access); each folder is looked up once.
export async function excludeBrowsableTargets<
  F extends { id: string; parentFolderId: string | null },
  I extends { id: string; folderId: string },
>({
  folders,
  items,
  getPath,
}: {
  folders: F[];
  items: I[];
  getPath: (folderId: string) => Promise<FolderPathEntry[] | null>;
}): Promise<{ folders: F[]; items: I[] }> {
  const containerIds = new Set<string>();
  for (const folder of folders) if (folder.parentFolderId) containerIds.add(folder.parentFolderId);
  for (const item of items) containerIds.add(item.folderId);

  const reachable = new Map<string, boolean>();
  await Promise.all(
    [...containerIds].map(async (folderId) => {
      reachable.set(folderId, isReachableByBrowsing(await getPath(folderId).catch(() => null)));
    }),
  );

  return {
    folders: folders.filter((folder) => !(folder.parentFolderId && reachable.get(folder.parentFolderId))),
    items: items.filter((item) => !reachable.get(item.folderId)),
  };
}
