import { prisma } from "@/lib/db";
import { archivePrisma } from "@/lib/docArchive/client";
import { setArchiveRoleAssignment } from "@/lib/docArchive/tenantRoles";
import { getModuleAccess } from "@/lib/users/access";

// Live group sharing. The archive package applies one rule's action set to
// every member of its subject role, but a group's members need different
// capability (Admin -> edit, Viewer -> view). So each sharing group G gets
// two hidden archive roles — "G's Admins" and "G's Viewers" (rows in
// ArchiveGroupLevelRole) — whose membership is kept in sync with G's
// membership and each member's Archive level. Sharing a folder/item with G
// grants the edit bundle to the Admin half and view to the Viewer half.
// Because the halves are live, someone added to G later (or promoted/
// demoted) gets the right access to everything G is shared with at once.
//
// Sync points: group membership changes (app/api/archive/roles/[roleId]/
// assignments) and Archive level changes (roleSync.ts).

type RawClient = {
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T>;
};
const db = archivePrisma as unknown as RawClient;

export type GroupLevel = "ADMIN" | "VIEWER";
export type GroupLevelRoleInfo = { groupRoleId: string; level: GroupLevel };
export type GroupLevelRoleIds = { adminRoleId: string; viewerRoleId: string };

type ModuleAccess = { enabled: boolean; level: string };

// Which hidden half (if any) a user belongs in for one group.
export function targetGroupLevel(isGroupMember: boolean, archiveAccess: ModuleAccess): GroupLevel | null {
  if (!isGroupMember || !archiveAccess.enabled) return null;
  return archiveAccess.level === "ADMIN" ? "ADMIN" : "VIEWER";
}

type RuleLike = { subjectType: "user" | "role"; subjectId: string };

// For the sharing UI: present a group's two hidden halves as one "role: G"
// subject. Its actions come from the Admin half when shared (that's where
// "manage sharing" lives), else from the Viewer half.
export function collapseGroupLevelRules<R extends RuleLike>(rules: R[], levelRoles: Map<string, GroupLevelRoleInfo>): R[] {
  const others: R[] = [];
  const byGroup = new Map<string, { admin: R[]; viewer: R[] }>();

  for (const rule of rules) {
    const info = rule.subjectType === "role" ? levelRoles.get(rule.subjectId) : undefined;
    if (!info) {
      others.push(rule);
      continue;
    }
    const bucket = byGroup.get(info.groupRoleId) ?? { admin: [], viewer: [] };
    (info.level === "ADMIN" ? bucket.admin : bucket.viewer).push(rule);
    byGroup.set(info.groupRoleId, bucket);
  }

  const collapsed: R[] = [];
  for (const [groupRoleId, bucket] of byGroup) {
    const chosen = bucket.admin.length > 0 ? bucket.admin : bucket.viewer;
    for (const rule of chosen) collapsed.push({ ...rule, subjectType: "role", subjectId: groupRoleId });
  }

  return [...others, ...collapsed];
}

export async function getGroupLevelRoleMap(companyId: string): Promise<Map<string, GroupLevelRoleInfo>> {
  const rows = await prisma.archiveGroupLevelRole.findMany({ where: { companyId }, select: { roleId: true, groupRoleId: true, level: true } });
  return new Map(rows.map((row) => [row.roleId, { groupRoleId: row.groupRoleId, level: row.level === "ADMIN" ? "ADMIN" : "VIEWER" }]));
}

export async function getGroupLevelRoleIds(groupRoleId: string): Promise<GroupLevelRoleIds | null> {
  const rows = await prisma.archiveGroupLevelRole.findMany({ where: { groupRoleId }, select: { roleId: true, level: true } });
  const adminRoleId = rows.find((row) => row.level === "ADMIN")?.roleId;
  const viewerRoleId = rows.find((row) => row.level === "VIEWER")?.roleId;
  return adminRoleId && viewerRoleId ? { adminRoleId, viewerRoleId } : null;
}

async function getGroupMemberIds(companyId: string, tenantId: string, groupRoleId: string): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ platformUserId: string }[]>(
    `
    SELECT "platformUserId" AS "platformUserId"
    FROM archive."archive_role_assignments"
    WHERE "companyId" = $1 AND "tenantId" = $2 AND "roleId" = $3 AND "removedAt" IS NULL
    `,
    companyId,
    tenantId,
    groupRoleId,
  );
  return rows.map((row) => row.platformUserId);
}

async function getArchiveAccess(companyId: string, userId: string): Promise<ModuleAccess> {
  const membership = await prisma.membership.findFirst({
    where: { companyId, userId, status: "ACTIVE" },
    select: { appAccess: { select: { module: true, enabled: true, level: true } } },
  });
  return membership ? getModuleAccess(membership, "ARCHIVE") : { enabled: false, level: "VIEWER" };
}

// Hidden roles are created by direct insert, bypassing the package's
// createArchiveRole (which needs the caller to hold namespace
// manage_permissions — same rationale as setArchiveRoleAssignment in
// tenantRoles.ts). The name embeds the group id so it can't collide with a
// real group's name.
async function createHiddenRole(companyId: string, tenantId: string, name: string, createdByUserId: string): Promise<string> {
  const rows = await db.$queryRawUnsafe<{ id: string }[]>(
    `
    INSERT INTO archive."archive_roles" ("id", "companyId", "tenantId", "name", "createdByUserId", "updatedAt")
    VALUES (gen_random_uuid(), $1, $2, $3, $4, now())
    RETURNING "id"
    `,
    companyId,
    tenantId,
    name,
    createdByUserId,
  );
  return rows[0].id;
}

// Returns the group's two hidden halves, creating and populating them from
// the group's current members the first time the group is shared.
export async function ensureGroupLevelRoles(
  companyId: string,
  tenantId: string,
  groupRoleId: string,
  createdByUserId: string,
): Promise<GroupLevelRoleIds> {
  const existing = await getGroupLevelRoleIds(groupRoleId);
  if (existing) return existing;

  const adminRoleId = await createHiddenRole(companyId, tenantId, `Group admins — ${groupRoleId}`, createdByUserId);
  const viewerRoleId = await createHiddenRole(companyId, tenantId, `Group viewers — ${groupRoleId}`, createdByUserId);
  await prisma.archiveGroupLevelRole.createMany({
    data: [
      { companyId, tenantId, groupRoleId, level: "ADMIN", roleId: adminRoleId },
      { companyId, tenantId, groupRoleId, level: "VIEWER", roleId: viewerRoleId },
    ],
  });

  for (const userId of await getGroupMemberIds(companyId, tenantId, groupRoleId)) {
    const level = targetGroupLevel(true, await getArchiveAccess(companyId, userId));
    await setArchiveRoleAssignment(companyId, tenantId, adminRoleId, userId, level === "ADMIN");
    await setArchiveRoleAssignment(companyId, tenantId, viewerRoleId, userId, level === "VIEWER");
  }

  return { adminRoleId, viewerRoleId };
}

// Re-derives one user's place in every group's hidden halves. Call after
// their group membership or Archive level changes.
export async function syncUserGroupLevelRoles(companyId: string, tenantId: string, userId: string): Promise<void> {
  const rows = await prisma.archiveGroupLevelRole.findMany({ where: { companyId }, select: { groupRoleId: true, level: true, roleId: true } });
  if (rows.length === 0) return;

  const groupIds = Array.from(new Set(rows.map((row) => row.groupRoleId)));
  const memberships = await db.$queryRawUnsafe<{ roleId: string }[]>(
    `
    SELECT "roleId" AS "roleId"
    FROM archive."archive_role_assignments"
    WHERE "companyId" = $1 AND "tenantId" = $2 AND "platformUserId" = $3 AND "roleId" = ANY($4::uuid[]) AND "removedAt" IS NULL
    `,
    companyId,
    tenantId,
    userId,
    groupIds,
  );
  const memberOf = new Set(memberships.map((row) => String(row.roleId)));
  const access = await getArchiveAccess(companyId, userId);

  for (const row of rows) {
    const level = targetGroupLevel(memberOf.has(row.groupRoleId), access);
    await setArchiveRoleAssignment(companyId, tenantId, row.roleId, userId, level === row.level);
  }
}
