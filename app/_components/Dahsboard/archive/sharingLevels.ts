// Pure helpers for FolderSharingPanel. A grant is shown as a base level
// (view / edit) plus an optional "can manage sharing" add-on, because that's
// the only shape the grant form produces: the base comes from the person's
// own Archive role (server-side, see lib/docArchive/groupShareExpansion.ts)
// and manage_permissions is the one thing the owner chooses.

export type SharingAction =
  | "view"
  | "create"
  | "upload"
  | "edit"
  | "delete"
  | "restore"
  | "move"
  | "manage_metadata"
  | "manage_status"
  | "manage_permissions";

export type GrantBase = "view" | "edit" | "custom";

export const VIEW_ACTIONS: SharingAction[] = ["view"];
export const EDIT_ACTIONS: SharingAction[] = [
  "view",
  "create",
  "upload",
  "edit",
  "delete",
  "restore",
  "move",
  "manage_metadata",
  "manage_status",
];

function sameSet(a: SharingAction[], b: SharingAction[]) {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((action) => setB.has(action));
}

export function describeGrant(actions: readonly SharingAction[]): { base: GrantBase; canManageSharing: boolean } {
  const canManageSharing = actions.includes("manage_permissions");
  const rest = Array.from(new Set(actions.filter((action) => action !== "manage_permissions")));
  const base: GrantBase = sameSet(rest, VIEW_ACTIONS) ? "view" : sameSet(rest, EDIT_ACTIONS) ? "edit" : "custom";
  return { base, canManageSharing };
}

// Avatar initials: first letter of the first two words; for an email, the
// local part split on . _ -
export function initialsFor(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "?";
  const source = trimmed.includes("@") ? trimmed.split("@")[0] : trimmed;
  const words = source.split(/[\s._-]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("") || "?";
}
