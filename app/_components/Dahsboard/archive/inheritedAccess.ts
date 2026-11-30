// Shapes the permissions GET's `effectiveAccess` (lib/docArchive/
// folderAccessList.ts) for FolderSharingPanel. Client-safe: no server
// imports.

export type EffectiveAccessEntry = {
  userId: string;
  source: "owner" | "admin-role" | "viewer-role" | "direct" | "group";
  // Decided by a rule on this target itself vs. inherited from a parent folder.
  local: boolean;
  groupRoleId: string | null;
};

export type InheritedAccessRow = {
  userId: string;
  source: "direct" | "group";
  groupRoleId: string | null;
};

// People who can open this target only because a PARENT folder shares it
// with them (directly or through a group). The panel's own rules list
// (local rules only) never shows them, so without these rows the item looks
// owner-only while the list view's user count says otherwise. Company
// admin/viewer defaults are excluded — they have their own section.
export function inheritedAccessRows(entries: EffectiveAccessEntry[]): InheritedAccessRow[] {
  return entries
    .filter((entry): entry is EffectiveAccessEntry & { source: "direct" | "group" } =>
      !entry.local && (entry.source === "direct" || entry.source === "group"),
    )
    .map((entry) => ({ userId: entry.userId, source: entry.source, groupRoleId: entry.groupRoleId }));
}

// Everyone who already has access however they got it — "Add access"
// mustn't offer them again.
export function usersWithAccess(entries: EffectiveAccessEntry[]): Set<string> {
  return new Set(entries.map((entry) => entry.userId));
}
