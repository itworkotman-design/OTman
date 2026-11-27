import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { archive } from "@/lib/docArchive/client";
import { getArchiveFolderDefaultRoleIds, getArchiveTenantRoleIds } from "@/lib/docArchive/tenantRoles";
import { getGroupLevelRoleMap } from "@/lib/docArchive/groupLevelRoles";

// The user-created archive groups — every archive role except the tenant's
// two system roles ("Admin"/"Viewer", see tenantRoles.ts), each folder's
// dedicated default-access role (ArchiveFolderDefaultRole) and each group's
// two hidden live-sharing halves (groupLevelRoles.ts). Backs the Roles
// management UI, the Sharing panel's group picker and reminder recipients.
// ctx must already be a namespace manager (ensureNamespaceManager).
export async function listUserFacingArchiveRoles(ctx: ArchiveContextInput) {
  const listResult = await archive.listArchiveRoles(ctx);
  if (!listResult.ok) return listResult;

  const [systemRoleIds, folderDefaultRoleIds, groupLevelRoles] = await Promise.all([
    getArchiveTenantRoleIds(ctx.companyId),
    getArchiveFolderDefaultRoleIds(ctx.companyId),
    getGroupLevelRoleMap(ctx.companyId),
  ]);
  const roles = listResult.value.filter(
    (role) =>
      !(systemRoleIds && (role.id === systemRoleIds.adminRoleId || role.id === systemRoleIds.viewerRoleId)) &&
      !folderDefaultRoleIds.has(role.id) &&
      !groupLevelRoles.has(role.id),
  );
  return { ok: true as const, value: roles };
}
