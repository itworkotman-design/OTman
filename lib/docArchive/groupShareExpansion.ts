import type { ArchiveContextInput, ArchivePermissionAction } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { ensureGroupLevelRoles } from "@/lib/docArchive/groupLevelRoles";
import { getModuleAccess } from "@/lib/users/access";
import { ARCHIVE_DEFAULT_ADMIN_ACTIONS, ARCHIVE_VIEWER_ACTIONS } from "@/lib/docArchive/context";

// A sharing group (an arbitrary named ArchiveRole — see ArchiveRolesPanel.tsx
// and FolderSharingPanel.tsx's "Group" option) is just a list of employees;
// it carries no capability of its own. Per explicit product decision, a
// group's members' actual capability on a folder/item ALWAYS matches their
// own real company Archive role (Admin -> can edit, Viewer -> can only
// view), never a level picked once for the whole group.
//
// Sharing is LIVE: the group's two hidden halves (its Admin members and its
// Viewer members — see groupLevelRoles.ts) get one rule each, and their
// membership follows the group, so someone added to the group later gets
// access to everything it's shared with immediately.

export type ArchiveLevel = "ADMIN" | "VIEWER";

// What a grant gives, purely by Archive level: an Admin always gets the full
// default bundle, sharing rights included (the same as the live Admin
// default — there's no separate "can also manage sharing" choice); a Viewer
// only ever views (they can't reach any sharing route anyway).
export function actionsForArchiveLevel(level: ArchiveLevel): ArchivePermissionAction[] {
  return level === "ADMIN" ? ARCHIVE_DEFAULT_ADMIN_ACTIONS : ARCHIVE_VIEWER_ACTIONS;
}

export async function getArchiveLevelForUser(companyId: string, userId: string): Promise<ArchiveLevel> {
  const membership = await prisma.membership.findFirst({
    where: { companyId, userId, status: "ACTIVE" },
    select: { appAccess: { select: { module: true, enabled: true, level: true } } },
  });
  if (!membership) return "VIEWER";
  return getModuleAccess(membership, "ARCHIVE").level === "ADMIN" ? "ADMIN" : "VIEWER";
}

export type GroupShareResult = { sharedWithAdmins: boolean };

// Shares a folder/item with a group: the full Admin bundle to the group's
// Admin half, view to its Viewer half. `skipAdmins`
// (set when the caller isn't the target's owner — only the owner may affect
// Admins, see sharingGuard.ts) leaves the Admin half out entirely.
export async function shareWithGroup(
  ctx: ArchiveContextInput,
  groupRoleId: string,
  targetType: "folder" | "item",
  targetId: string,
  opts: { skipAdmins?: boolean } = {},
): Promise<GroupShareResult> {
  const halves = await ensureGroupLevelRoles(ctx.companyId, ctx.tenantId, groupRoleId, ctx.userId);
  const grants: { roleId: string; actions: ArchivePermissionAction[] }[] = [
    { roleId: halves.viewerRoleId, actions: actionsForArchiveLevel("VIEWER") },
  ];
  if (!opts.skipAdmins) grants.unshift({ roleId: halves.adminRoleId, actions: actionsForArchiveLevel("ADMIN") });

  for (const grant of grants) {
    for (const action of grant.actions) {
      const result = await archive.setPermissionRule(ctx, {
        targetType,
        targetId,
        subjectType: "role",
        subjectId: grant.roleId,
        action,
        effect: "allow",
      });
      if (!result.ok) {
        throw new Error(`Failed to share "${action}" with group ${groupRoleId}: ${result.error.message}`);
      }
    }
  }

  return { sharedWithAdmins: !opts.skipAdmins };
}
