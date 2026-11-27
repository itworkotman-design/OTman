import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive, archivePrisma } from "@/lib/docArchive/client";
import type { ActiveMembership } from "@/lib/auth/membership";
import { ARCHIVE_PERMISSION_ACTIONS, type ArchivePermissionAction } from "@customprojects/custom-archive";
import {
  ARCHIVE_DEFAULT_ADMIN_ACTIONS,
  ensureNamespaceManager,
  FOLDER_CREATOR_GRANTED_ACTIONS,
  listCopyableParentRules,
} from "@/lib/docArchive/context";
import { ensureArchiveTenantRoles } from "@/lib/docArchive/tenantRoles";
import { planPermissionRebuild, rulesToRevoke, type PermissionRuleKey } from "@/lib/docArchive/entityReset";

// Deleting a folder/item clears what hangs off it, and restoring one resets
// it — and everything inside it — to how a brand-new one would be (product
// decision). The subtree is the entity plus every descendant that isn't
// deleted on its own (the package only marks the deleted folder itself, its
// contents just become unreachable); a separately deleted descendant gets
// the same treatment on its own restore.
//
//   On delete:  reminders (+ dashboard rows), everyone's Quick access pins,
//               and shortcuts elsewhere that point at items inside.
//   On restore: all sharing (person/group allows, blocks, an Admin freeze)
//               rebuilt like a new one (planPermissionRebuild); owner = the
//               restorer; status Active; due/expiry dates and tags cleared;
//               and the delete-time clean-up again (covers anything deleted
//               before this existed).
// Content (sections, files, text, names, codes) is untouched.

type RawClient = { $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T> };
const db = archivePrisma as unknown as RawClient;

export type EntityKind = "item" | "folder";

type Subtree = {
  top: { kind: EntityKind; id: string; parentFolderId: string | null };
  // Folders below the top one (the top folder itself is in folderIds).
  descendantFolders: { id: string; parentFolderId: string | null }[];
  folderIds: string[];
  itemIds: string[];
};

export type ResetFailure = { targetType: EntityKind; id: string; step: string; message: string };

async function collectSubtree(companyId: string, tenantId: string, kind: EntityKind, id: string): Promise<Subtree | null> {
  if (kind === "item") {
    const rows = await db.$queryRawUnsafe<{ folderId: string }[]>(
      `SELECT "folderId"::text AS "folderId" FROM archive."archive_items" WHERE "companyId" = $1 AND "tenantId" = $2 AND "id" = $3::uuid`,
      companyId,
      tenantId,
      id,
    );
    if (rows.length === 0) return null;
    return { top: { kind, id, parentFolderId: rows[0].folderId }, descendantFolders: [], folderIds: [], itemIds: [id] };
  }

  const folders = await db.$queryRawUnsafe<{ id: string; parentFolderId: string | null; depth: number }[]>(
    `WITH RECURSIVE tree AS (
       SELECT f."id", f."parentFolderId", 0 AS depth FROM archive."archive_folders" f
       WHERE f."companyId" = $1 AND f."tenantId" = $2 AND f."id" = $3::uuid
       UNION ALL
       SELECT c."id", c."parentFolderId", t.depth + 1 FROM archive."archive_folders" c
       JOIN tree t ON c."parentFolderId" = t."id"
       WHERE c."deletedAt" IS NULL
     )
     SELECT "id"::text AS "id", "parentFolderId"::text AS "parentFolderId", depth FROM tree ORDER BY depth`,
    companyId,
    tenantId,
    id,
  );
  if (folders.length === 0) return null;
  const folderIds = folders.map((folder) => folder.id);
  const items = await db.$queryRawUnsafe<{ id: string }[]>(
    `SELECT "id"::text AS "id" FROM archive."archive_items"
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "folderId" = ANY($3::uuid[]) AND "deletedAt" IS NULL`,
    companyId,
    tenantId,
    folderIds,
  );
  return {
    top: { kind, id, parentFolderId: folders[0].parentFolderId },
    descendantFolders: folders.slice(1).map(({ id: folderId, parentFolderId }) => ({ id: folderId, parentFolderId })),
    folderIds,
    itemIds: items.map((item) => item.id),
  };
}

// Reminders (occurrences cascade) + the legacy single-reminder notes, pins
// and shortcuts pointing at items inside.
async function clearAttachments(subtree: Subtree): Promise<void> {
  const { folderIds, itemIds } = subtree;
  await prisma.archiveReminder.deleteMany({
    where: { OR: [{ entityKind: "FOLDER", entityId: { in: folderIds } }, { entityKind: "ITEM", entityId: { in: itemIds } }] },
  });
  await prisma.archiveFolderReminderNote.deleteMany({ where: { folderId: { in: folderIds } } });
  await prisma.archiveItemReminderNote.deleteMany({ where: { itemId: { in: itemIds } } });
  await prisma.archiveItemShortcut.deleteMany({ where: { itemId: { in: itemIds } } });
  if (folderIds.length > 0) await db.$queryRawUnsafe(`DELETE FROM archive."archive_folder_pins" WHERE "folderId" = ANY($1::uuid[])`, folderIds);
  if (itemIds.length > 0) await db.$queryRawUnsafe(`DELETE FROM archive."archive_item_pins" WHERE "itemId" = ANY($1::uuid[])`, itemIds);
}

type ActiveRule = PermissionRuleKey & { id: string };

async function activeRulesOn(ctx: ArchiveContextInput, targetType: EntityKind, targetId: string): Promise<ActiveRule[]> {
  return db.$queryRawUnsafe<ActiveRule[]>(
    `SELECT "id"::text AS "id", "subjectType" AS "subjectType", "subjectId" AS "subjectId", "action" AS "action", "effect" AS "effect"
     FROM archive."archive_permissions"
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "targetType" = $3 AND "targetId" = $4 AND "revokedAt" IS NULL`,
    ctx.companyId,
    ctx.tenantId,
    targetType,
    targetId,
  );
}

// Same raw revoke as adminDefaultAccess.ts.
async function revokeRules(ctx: ArchiveContextInput, ruleIds: string[]): Promise<void> {
  if (ruleIds.length === 0) return;
  await db.$queryRawUnsafe(
    `UPDATE archive."archive_permissions" SET "revokedAt" = now(), "revokedByUserId" = $3
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "id" = ANY($4::uuid[]) AND "revokedAt" IS NULL`,
    ctx.companyId,
    ctx.tenantId,
    ctx.userId,
    ruleIds,
  );
}

async function rebuildTargetRules(
  ctx: ArchiveContextInput,
  targetType: EntityKind,
  targetId: string,
  wanted: PermissionRuleKey[],
  failures: ResetFailure[],
): Promise<void> {
  // 1. Lift blocks (only ever adds access), so the restorer can't be locked
  //    out by an old deny while granting.
  const before = await activeRulesOn(ctx, targetType, targetId);
  await revokeRules(
    ctx,
    before.filter((rule) => rule.effect === "deny").map((rule) => rule.id),
  );

  // 2. Grant the wanted rules (an identical active rule is reused as-is).
  let grantFailed = false;
  for (const rule of wanted) {
    const result = await archive.setPermissionRule(ctx, {
      targetType,
      targetId,
      subjectType: rule.subjectType,
      subjectId: rule.subjectId,
      action: rule.action as ArchivePermissionAction,
      effect: rule.effect,
    });
    if (!result.ok) {
      grantFailed = true;
      failures.push({ targetType, id: targetId, step: `permissions:grant ${rule.subjectType} ${rule.action}`, message: result.error.message });
    }
  }
  if (grantFailed) return; // keep the old rules rather than risk a lock-out

  // 3. Revoke everything else.
  await revokeRules(ctx, rulesToRevoke(await activeRulesOn(ctx, targetType, targetId), wanted));
}

// Called after a successful soft delete.
export async function clearDeletedEntity(ctx: ArchiveContextInput, kind: EntityKind, id: string): Promise<void> {
  const subtree = await collectSubtree(ctx.companyId, ctx.tenantId, kind, id);
  if (subtree) await clearAttachments(subtree);
}

// Called after a successful restore; returns what couldn't be reset (the
// restore itself already succeeded).
export async function resetRestoredEntity(
  ctx: ArchiveContextInput,
  actorRole: ActiveMembership["role"],
  kind: EntityKind,
  id: string,
): Promise<ResetFailure[]> {
  const failures: ResetFailure[] = [];
  const subtree = await collectSubtree(ctx.companyId, ctx.tenantId, kind, id);
  if (!subtree) return failures;
  const { folderIds, itemIds } = subtree;

  await clearAttachments(subtree);

  // Tags (plain join rows, no history).
  if (folderIds.length > 0) await db.$queryRawUnsafe(`DELETE FROM archive."archive_folder_tags" WHERE "folderId" = ANY($1::uuid[])`, folderIds);
  if (itemIds.length > 0) await db.$queryRawUnsafe(`DELETE FROM archive."archive_item_tags" WHERE "itemId" = ANY($1::uuid[])`, itemIds);

  // Sharing, rebuilt like creation does — grant-first per target (see
  // entityReset.ts): lift blocks, grant the wanted rules while the old
  // access still works, then revoke the old ones that aren't wanted. If a
  // grant fails the old rules are kept, so nobody gets locked out.
  await ensureNamespaceManager(ctx, actorRole);
  for (const folder of planPermissionRebuild(subtree.top, subtree.descendantFolders)) {
    const wanted: PermissionRuleKey[] = [];
    if (folder.creator) {
      // A new top-level folder's creator also gets the package's root
      // bootstrap rules (every action); a subfolder's creator gets the
      // creator capabilities and the rest via the parent copy.
      const creatorActions = folder.source.kind === "root-default" ? ARCHIVE_PERMISSION_ACTIONS : FOLDER_CREATOR_GRANTED_ACTIONS;
      for (const action of creatorActions) wanted.push({ subjectType: "user", subjectId: ctx.userId, action, effect: "allow" });
    }
    if (folder.source.kind === "root-default") {
      const { adminRoleId } = await ensureArchiveTenantRoles(ctx);
      for (const action of ARCHIVE_DEFAULT_ADMIN_ACTIONS) wanted.push({ subjectType: "role", subjectId: adminRoleId, action, effect: "allow" });
    } else {
      wanted.push(...(await listCopyableParentRules(ctx, folder.source.fromFolderId)));
    }
    await rebuildTargetRules(ctx, "folder", folder.folderId, wanted, failures);
  }
  // Items have no sharing of their own: they inherit from their folder.
  for (const itemId of itemIds) await rebuildTargetRules(ctx, "item", itemId, [], failures);

  // Status first: owner/dates can't be changed while archived.
  const targets: { kind: EntityKind; id: string }[] = [
    ...folderIds.map((folderId) => ({ kind: "folder" as const, id: folderId })),
    ...itemIds.map((itemId) => ({ kind: "item" as const, id: itemId })),
  ];
  for (const target of targets) {
    const isItem = target.kind === "item";
    const status = isItem
      ? await archive.setItemStatus(ctx, target.id, { status: "active" })
      : await archive.setFolderStatus(ctx, target.id, { status: "active" });
    if (!status.ok) failures.push({ targetType: target.kind, id: target.id, step: "status", message: status.error.message });

    const owner = isItem
      ? await archive.setItemOwner(ctx, target.id, { ownerUserId: ctx.userId })
      : await archive.setFolderOwner(ctx, target.id, { ownerUserId: ctx.userId });
    if (!owner.ok) failures.push({ targetType: target.kind, id: target.id, step: "owner", message: owner.error.message });

    const dates = isItem
      ? await archive.setItemDates(ctx, target.id, { dueAt: null, expiresAt: null })
      : await archive.setFolderDates(ctx, target.id, { dueAt: null, expiresAt: null });
    if (!dates.ok) failures.push({ targetType: target.kind, id: target.id, step: "dates", message: dates.error.message });
  }

  if (failures.length > 0) console.error(`[archive-reset] restored ${kind} ${id} with ${failures.length} reset failure(s):`, failures);
  return failures;
}
