import { prisma } from "@/lib/db";
import { getModuleAccess } from "@/lib/users/access";
import { getArchiveTenantRoleIds, reconcileArchiveRoleAssignment } from "@/lib/docArchive/tenantRoles";
import { syncUserGroupLevelRoles } from "@/lib/docArchive/groupLevelRoles";
import { removeFromFixedAdminLists } from "@/lib/docArchive/adminDefaultAccess";
import { handOverArchiveOwnership } from "@/lib/docArchive/ownershipHandover";

// Keeps a membership's ArchiveRoleAssignment in sync with their current
// ARCHIVE MembershipAppAccess row, so the live Admin default (see
// grantDefaultRoleAccessOnRootFolder in context.ts) and live group sharing
// reflect who's currently an Archive-Admin/Viewer. Call after any write to
// that row — see the three call sites: app/api/auth/memberships/
// [membershipId]/app-access/route.ts, lib/auth/userCreate.ts,
// lib/auth/inviteAccept.ts (confirmed to be the only three places ARCHIVE's
// MembershipAppAccess row is ever written).
//
// Someone who is no longer an Admin also loses ownership of their folders/
// items to the company owner (ownershipHandover.ts) and is taken off every
// frozen folder's fixed Admin list (adminDefaultAccess.ts).
//
// A no-op if this tenant hasn't bootstrapped its Archive roles yet (nobody
// has created a root folder there) — ensureArchiveTenantRoles' own
// first-time backfill, or the one-off scripts/backfill-archive-roles.ts
// migration script, catches every membership up once that happens.
export async function syncArchiveRoleAssignment(companyId: string, tenantId: string, userId: string): Promise<void> {
  const roleIds = await getArchiveTenantRoleIds(companyId);
  if (!roleIds) return;

  const membership = await prisma.membership.findFirst({
    where: { companyId, userId, status: "ACTIVE" },
    select: { appAccess: { select: { module: true, enabled: true, level: true } } },
  });
  if (!membership) {
    await stopBeingAdmin(companyId, tenantId, userId);
    return;
  }

  const access = getModuleAccess(membership, "ARCHIVE");
  await reconcileArchiveRoleAssignment(companyId, tenantId, userId, roleIds, access);
  // Their level may have changed, so move them to the right half of every
  // group they're in (live group sharing — see groupLevelRoles.ts).
  await syncUserGroupLevelRoles(companyId, tenantId, userId);

  if (!access.enabled || access.level !== "ADMIN") {
    await stopBeingAdmin(companyId, tenantId, userId);
  }
}

// Ownership goes to the company owner first (so the handed-over targets are
// no longer theirs), then they come off every fixed Admin list.
async function stopBeingAdmin(companyId: string, tenantId: string, userId: string): Promise<void> {
  await handOverArchiveOwnership(companyId, tenantId, userId);
  await removeFromFixedAdminLists(companyId, tenantId, userId);
}
