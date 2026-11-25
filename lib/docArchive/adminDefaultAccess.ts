import type { ArchiveContextInput, ArchivePermissionAction, ArchivePermissionEffect } from "@customprojects/custom-archive";
import { archive, archivePrisma } from "@/lib/docArchive/client";
import { ARCHIVE_DEFAULT_ADMIN_ACTIONS } from "@/lib/docArchive/context";
import { listEffectiveFolderAccess, listEffectiveItemAccess, type FolderAccessEntry } from "@/lib/docArchive/folderAccessList";
import { getActiveArchiveAdminUserIds, getArchiveTenantRoleIds } from "@/lib/docArchive/tenantRoles";

// Default Admin access is LIVE: every root folder grants the company-wide
// Admin role (kept in sync with User Management by roleSync.ts), and
// everything below inherits it — so someone made Admin later gets the whole
// archive automatically.
//
// Removing an Admin from a folder/item FREEZES it (product decision): from
// then on its Admin list is fixed and Admins added to the app later don't
// get it. The package can't stop a role inheriting for some members only
// (a role deny beats a role allow at the same target, and a direct user
// rule beats both), so a freeze is:
//   1. an explicit user allow (full default bundle) for every Admin who
//      currently has access, except the removed one;
//   2. a role DENY for the live Admin role on the target;
//   3. a user deny for the removed Admin (so they show as "Blocked").
// Descendants inherit all three, so the freeze cascades. If the target is
// already frozen (nobody has access via the live role any more), removing
// someone is just step 3.

export type ArchiveTarget = { targetType: "folder" | "item"; targetId: string; ownerUserId: string | null };

export type DefaultAdminRemovalPlan = { mode: "freeze"; keepUserIds: string[] } | { mode: "deny" };

export function planDefaultAdminRemoval(
  entries: FolderAccessEntry[],
  removedUserId: string,
  adminUserIds: Set<string>,
): DefaultAdminRemovalPlan {
  const removed = entries.find((entry) => entry.userId === removedUserId);
  if (!removed || removed.source !== "admin-role") return { mode: "deny" };

  // Admins reaching it via a group are kept too — the role deny would
  // otherwise cut them off whenever the group rule sits on this same target.
  // Admins with their own direct rule (and the owner) don't need one.
  const keepUserIds = entries
    .filter(
      (entry) =>
        entry.userId !== removedUserId &&
        adminUserIds.has(entry.userId) &&
        (entry.source === "admin-role" || entry.source === "group"),
    )
    .map((entry) => entry.userId);

  return { mode: "freeze", keepUserIds };
}

async function listAccess(ctx: ArchiveContextInput, target: ArchiveTarget): Promise<FolderAccessEntry[]> {
  const owner = target.ownerUserId ?? "";
  return target.targetType === "folder"
    ? listEffectiveFolderAccess(ctx.companyId, ctx.tenantId, target.targetId, owner)
    : listEffectiveItemAccess(ctx.companyId, ctx.tenantId, target.targetId, owner);
}

async function setRules(
  ctx: ArchiveContextInput,
  target: ArchiveTarget,
  subjectType: "user" | "role",
  subjectId: string,
  effect: ArchivePermissionEffect,
  actions: ArchivePermissionAction[],
): Promise<void> {
  for (const action of actions) {
    const result = await archive.setPermissionRule(ctx, {
      targetType: target.targetType,
      targetId: target.targetId,
      subjectType,
      subjectId,
      action,
      effect,
    });
    if (!result.ok) throw new Error(`Failed to set ${effect} "${action}" for ${subjectType} ${subjectId}: ${result.error.message}`);
  }
}

export async function removeDefaultAdminAccess(ctx: ArchiveContextInput, target: ArchiveTarget, userId: string): Promise<DefaultAdminRemovalPlan> {
  const [entries, adminUserIds, roleIds] = await Promise.all([
    listAccess(ctx, target),
    getActiveArchiveAdminUserIds(ctx.companyId).then((ids) => new Set(ids)),
    getArchiveTenantRoleIds(ctx.companyId),
  ]);
  const plan = planDefaultAdminRemoval(entries, userId, adminUserIds);

  if (plan.mode === "freeze" && roleIds) {
    // Grant the kept Admins (and an Admin owner, belt and braces) before the
    // role deny lands, so nobody is locked out in between.
    const keep = new Set(plan.keepUserIds);
    if (target.ownerUserId && adminUserIds.has(target.ownerUserId)) keep.add(target.ownerUserId);
    for (const keepUserId of keep) {
      await setRules(ctx, target, "user", keepUserId, "allow", ARCHIVE_DEFAULT_ADMIN_ACTIONS);
    }
    await setRules(ctx, target, "role", roleIds.adminRoleId, "deny", ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  }

  await setRules(ctx, target, "user", userId, "deny", ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  return plan;
}

// Lifts a block. On a live target, removing the deny is enough (the live
// Admin role grants again). On a frozen one that leaves an Admin with
// nothing, so they're put back on the fixed list with an explicit allow.
export async function restoreBlockedAccess(
  ctx: ArchiveContextInput,
  target: ArchiveTarget,
  userId: string,
  deniedActions: ArchivePermissionAction[],
): Promise<void> {
  for (const action of deniedActions) {
    const result = await archive.revokePermissionRule(ctx, {
      targetType: target.targetType,
      targetId: target.targetId,
      subjectType: "user",
      subjectId: userId,
      action,
    });
    if (!result.ok) throw new Error(`Failed to revoke "${action}" for ${userId}: ${result.error.message}`);
  }

  const [entries, adminUserIds] = await Promise.all([listAccess(ctx, target), getActiveArchiveAdminUserIds(ctx.companyId)]);
  if (adminUserIds.includes(userId) && !entries.some((entry) => entry.userId === userId)) {
    await setRules(ctx, target, "user", userId, "allow", ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  }
}

type RawClient = { $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T> };
const db = archivePrisma as unknown as RawClient;

// Takes someone off every fixed Admin list once they're no longer an Admin
// (demoted, Archive access disabled, or gone from the company) — called by
// roleSync.ts. A fixed list is the set of user ALLOW rules sitting on a
// frozen target (one that carries a deny for the live Admin role), so this
// revokes the person's allow rules on exactly those targets. Their own
// folders/items are skipped: the creator's grants live on the same target.
// Re-promoting them later doesn't put them back — frozen means frozen.
export async function removeFromFixedAdminLists(companyId: string, tenantId: string, userId: string): Promise<number> {
  const roleIds = await getArchiveTenantRoleIds(companyId);
  if (!roleIds) return 0;

  const revoked = await db.$queryRawUnsafe<{ id: string }[]>(
    `
    UPDATE archive."archive_permissions" p
    SET "revokedAt" = now(), "revokedByUserId" = $3
    WHERE p."companyId" = $1 AND p."tenantId" = $2
      AND p."subjectType" = 'user' AND p."subjectId" = $3
      AND p."effect" = 'allow' AND p."revokedAt" IS NULL
      AND EXISTS (
        SELECT 1 FROM archive."archive_permissions" d
        WHERE d."companyId" = $1 AND d."tenantId" = $2
          AND d."targetType" = p."targetType" AND d."targetId" = p."targetId"
          AND d."subjectType" = 'role' AND d."subjectId" = $4
          AND d."effect" = 'deny' AND d."revokedAt" IS NULL
      )
      AND NOT EXISTS (
        SELECT 1 FROM archive."archive_folders" f
        WHERE p."targetType" = 'folder' AND f."id"::text = p."targetId" AND f."ownerUserId" = $3
      )
      AND NOT EXISTS (
        SELECT 1 FROM archive."archive_items" i
        WHERE p."targetType" = 'item' AND i."id"::text = p."targetId" AND i."ownerUserId" = $3
      )
    RETURNING p."id"
    `,
    companyId,
    tenantId,
    userId,
    roleIds.adminRoleId,
  );
  return revoked.length;
}

// True when the live Admin role is denied on this target or any ancestor
// folder — i.e. its Admin list is frozen (see the header comment).
export async function isAdminDefaultFrozen(ctx: ArchiveContextInput, target: ArchiveTarget): Promise<boolean> {
  const roleIds = await getArchiveTenantRoleIds(ctx.companyId);
  if (!roleIds) return false;

  // $3/$4 are declared text explicitly: "targetId" is a text column but the
  // folder/item "id"s are uuid, so an untyped $4 would be inferred as uuid
  // from its first use and then fail the text comparison below.
  const rows = await db.$queryRawUnsafe<{ frozen: boolean }[]>(
    `
    WITH RECURSIVE chain AS (
      SELECT f."id", f."parentFolderId"
      FROM archive."archive_folders" f
      WHERE f."id" = (
        CASE WHEN $3::text = 'item'
          THEN (SELECT i."folderId" FROM archive."archive_items" i WHERE i."id" = ($4::text)::uuid)
          ELSE ($4::text)::uuid
        END
      )
      UNION ALL
      SELECT p."id", p."parentFolderId"
      FROM archive."archive_folders" p
      JOIN chain c ON p."id" = c."parentFolderId"
    )
    SELECT EXISTS (
      SELECT 1 FROM archive."archive_permissions" r
      WHERE r."companyId" = $1 AND r."tenantId" = $2
        AND r."subjectType" = 'role' AND r."subjectId" = $5
        AND r."effect" = 'deny' AND r."revokedAt" IS NULL
        AND (
          (r."targetType" = 'folder' AND r."targetId" IN (SELECT "id"::text FROM chain))
          OR (r."targetType" = 'item' AND $3::text = 'item' AND r."targetId" = $4::text)
        )
    ) AS "frozen"
    `,
    ctx.companyId,
    ctx.tenantId,
    target.targetType,
    target.targetId,
    roleIds.adminRoleId,
  );
  return Boolean(rows[0]?.frozen);
}
