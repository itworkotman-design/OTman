import type { ArchivePermissionAction, ArchivePermissionEffect } from "@customprojects/custom-archive";
import { ARCHIVE_DEFAULT_ADMIN_ACTIONS, ARCHIVE_VIEWER_ACTIONS } from "@/lib/docArchive/context";

// Which actions a direct user rule from the permissions POST covers.
// - allow: by the person's Archive level (Admin → full default bundle,
//   Viewer → view only), see groupShareExpansion.actionsForArchiveLevel.
// - deny ("Remove from this item/folder" on someone who only inherits
//   access): EVERY action, whatever their level — inherited grants (legacy
//   per-user folder grants in particular) can carry more than their level
//   implies, and a view-only deny would leave the rest of them in place.
export function shareRuleActions(input: {
  effect: ArchivePermissionEffect;
  explicitActions: ArchivePermissionAction[] | null;
  level: "ADMIN" | "VIEWER";
}): ArchivePermissionAction[] {
  if (input.explicitActions) return input.explicitActions;
  if (input.effect === "deny") return ARCHIVE_DEFAULT_ADMIN_ACTIONS;
  return input.level === "ADMIN" ? ARCHIVE_DEFAULT_ADMIN_ACTIONS : ARCHIVE_VIEWER_ACTIONS;
}
