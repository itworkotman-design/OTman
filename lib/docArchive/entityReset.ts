// Pure part of resetting a restored archive folder/item to how a brand-new
// one would be (see resetArchiveEntity.ts for the I/O).
//
// Sharing is rebuilt the way creation does it (app/api/archive/folders
// POST): the creator — here the person restoring — gets the creator
// capabilities on the restored folder, which then copies its parent's
// sharing or, at the top level, gets the company's default Admin access.
// Folders below it copy their own parent's, top-down, so each copy sees the
// already-rebuilt parent. Items get nothing of their own: a new item just
// inherits from its folder.
//
// Each target is rebuilt grant-first: blocks are lifted, the wanted rules
// granted while the old access still works, and only then are the old rules
// that aren't wanted revoked (rulesToRevoke). Revoking first locks the
// restorer out of the very folder they're rebuilding.

export type FolderRebuild = {
  folderId: string;
  // Grant the restorer the folder creator capabilities.
  creator: boolean;
  source: { kind: "root-default" } | { kind: "copy-parent"; fromFolderId: string };
};

export function planPermissionRebuild(
  restored: { kind: "folder" | "item"; id: string; parentFolderId: string | null },
  descendantFolders: { id: string; parentFolderId: string | null }[],
): FolderRebuild[] {
  if (restored.kind === "item") return [];

  const plan: FolderRebuild[] = [
    {
      folderId: restored.id,
      creator: true,
      source: restored.parentFolderId ? { kind: "copy-parent", fromFolderId: restored.parentFolderId } : { kind: "root-default" },
    },
  ];

  // Breadth-first from the restored folder.
  const childrenOf = new Map<string, string[]>();
  for (const folder of descendantFolders) {
    if (!folder.parentFolderId) continue;
    childrenOf.set(folder.parentFolderId, [...(childrenOf.get(folder.parentFolderId) ?? []), folder.id]);
  }
  const queue = [restored.id];
  while (queue.length > 0) {
    const parentId = queue.shift() as string;
    for (const childId of childrenOf.get(parentId) ?? []) {
      plan.push({ folderId: childId, creator: false, source: { kind: "copy-parent", fromFolderId: parentId } });
      queue.push(childId);
    }
  }
  return plan;
}

export type PermissionRuleKey = {
  subjectType: "user" | "role";
  subjectId: string;
  action: string;
  effect: "allow" | "deny";
};

const keyOf = (rule: PermissionRuleKey) => `${rule.subjectType}|${rule.subjectId}|${rule.action}|${rule.effect}`;

// Ids of the active rules on a target that aren't one of the wanted ones.
export function rulesToRevoke(active: (PermissionRuleKey & { id: string })[], wanted: PermissionRuleKey[]): string[] {
  const wantedKeys = new Set(wanted.map(keyOf));
  return active.filter((rule) => !wantedKeys.has(keyOf(rule))).map((rule) => rule.id);
}
