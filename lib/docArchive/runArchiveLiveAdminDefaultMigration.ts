import { prisma } from "@/lib/db";
import { archivePrisma } from "@/lib/docArchive/client";
import { ARCHIVE_DEFAULT_ADMIN_ACTIONS } from "@/lib/docArchive/context";

// One-time (idempotent, safe to re-run) migration from the per-folder
// snapshot Admin default (ArchiveFolderDefaultRole: one fixed role per root
// folder holding whoever was Admin when it was created, copied down onto
// subfolders) to the LIVE model (adminDefaultAccess.ts): every root folder
// grants the company-wide Admin role, subfolders inherit it.
//
// Per company:
//   1. every root folder that had a default (old snapshot role or the
//      legacy company Admin role) gets the company Admin role with the full
//      default bundle, manage_permissions included;
//   2. every rule held by an old snapshot role is revoked (root and copies);
//   3. company-Admin-role ALLOW rules copied onto subfolders are revoked, so
//      inheritance (and any removal higher up) cascades.
// Existing per-person removals (user deny rules) are left untouched, so
// those people stay removed — the folders themselves become live, not
// frozen (product decision).
//
// Raw SQL against the archive package's table, same as ensureNamespaceManager:
// all columns text except "id" (uuid) — folders are joined on "id"::text.

type RawClient = { $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T> };
const db = archivePrisma as unknown as RawClient;

const ROOT_GRANTS = `
  WITH roots AS (
    SELECT p."targetId", MIN(p."grantedByUserId") AS "grantedBy"
    FROM archive."archive_permissions" p
    JOIN archive."archive_folders" f ON f."id"::text = p."targetId"
    WHERE p."companyId" = $1 AND p."tenantId" = $2
      AND p."targetType" = 'folder' AND p."subjectType" = 'role'
      AND (p."subjectId" = $3 OR p."subjectId" = ANY($4::text[]))
      AND p."action" = 'view' AND p."effect" = 'allow' AND p."revokedAt" IS NULL
      AND f."parentFolderId" IS NULL AND f."deletedAt" IS NULL
    GROUP BY p."targetId"
  ),
  missing AS (
    SELECT r."targetId", r."grantedBy", a."action"
    FROM roots r CROSS JOIN unnest($5::text[]) AS a("action")
    WHERE NOT EXISTS (
      SELECT 1 FROM archive."archive_permissions" m
      WHERE m."companyId" = $1 AND m."tenantId" = $2
        AND m."targetType" = 'folder' AND m."targetId" = r."targetId"
        AND m."subjectType" = 'role' AND m."subjectId" = $3
        AND m."action" = a."action" AND m."revokedAt" IS NULL
    )
  )
`;

const SNAPSHOT_RULES = `
  FROM archive."archive_permissions" p
  WHERE p."companyId" = $1 AND p."tenantId" = $2
    AND p."subjectType" = 'role' AND p."subjectId" = ANY($3::text[])
    AND p."revokedAt" IS NULL
`;

const COPIED_ADMIN_RULES = `
  FROM archive."archive_folders" f
  WHERE f."id"::text = p."targetId" AND f."parentFolderId" IS NOT NULL
    AND p."companyId" = $1 AND p."tenantId" = $2
    AND p."targetType" = 'folder' AND p."subjectType" = 'role' AND p."subjectId" = $3
    AND p."effect" = 'allow' AND p."revokedAt" IS NULL
`;

export type LiveAdminDefaultMigrationSummary = {
  apply: boolean;
  companies: number;
  rootGrantsAdded: number;
  snapshotRulesRevoked: number;
  copiedAdminRulesRevoked: number;
};

export async function runArchiveLiveAdminDefaultMigration(apply: boolean): Promise<LiveAdminDefaultMigrationSummary> {
  const tenants = await prisma.archiveTenantRoles.findMany({ select: { companyId: true, tenantId: true, adminRoleId: true } });
  const summary: LiveAdminDefaultMigrationSummary = { apply, companies: tenants.length, rootGrantsAdded: 0, snapshotRulesRevoked: 0, copiedAdminRulesRevoked: 0 };

  for (const { companyId, tenantId, adminRoleId } of tenants) {
    const snapshotRoleIds = (await prisma.archiveFolderDefaultRole.findMany({ where: { companyId }, select: { roleId: true } })).map((row) => row.roleId);

    if (!apply) {
      const [grants] = await db.$queryRawUnsafe<{ count: number }[]>(
        `${ROOT_GRANTS} SELECT COUNT(*)::int AS count FROM missing`,
        companyId, tenantId, adminRoleId, snapshotRoleIds, ARCHIVE_DEFAULT_ADMIN_ACTIONS,
      );
      const [snapshot] = await db.$queryRawUnsafe<{ count: number }[]>(`SELECT COUNT(*)::int AS count ${SNAPSHOT_RULES}`, companyId, tenantId, snapshotRoleIds);
      const [copied] = await db.$queryRawUnsafe<{ count: number }[]>(
        `SELECT COUNT(*)::int AS count FROM archive."archive_permissions" p WHERE EXISTS (SELECT 1 ${COPIED_ADMIN_RULES})`,
        companyId, tenantId, adminRoleId,
      );
      summary.rootGrantsAdded += grants.count;
      summary.snapshotRulesRevoked += snapshot.count;
      summary.copiedAdminRulesRevoked += copied.count;
      continue;
    }

    // Grant first, revoke after, so no root is ever without a default.
    const added = await db.$queryRawUnsafe<{ id: string }[]>(
      `${ROOT_GRANTS}
      INSERT INTO archive."archive_permissions"
        ("id", "companyId", "tenantId", "targetType", "targetId", "subjectType", "subjectId", "action", "effect", "grantedByUserId")
      SELECT gen_random_uuid(), $1, $2, 'folder', "targetId", 'role', $3, "action", 'allow', "grantedBy" FROM missing
      ON CONFLICT DO NOTHING
      RETURNING "id"`,
      companyId, tenantId, adminRoleId, snapshotRoleIds, ARCHIVE_DEFAULT_ADMIN_ACTIONS,
    );
    const revokedSnapshot = await db.$queryRawUnsafe<{ id: string }[]>(
      `UPDATE archive."archive_permissions" p SET "revokedAt" = now(), "revokedByUserId" = p."grantedByUserId"
      WHERE p."id" IN (SELECT p."id" ${SNAPSHOT_RULES})
      RETURNING p."id"`,
      companyId, tenantId, snapshotRoleIds,
    );
    const revokedCopies = await db.$queryRawUnsafe<{ id: string }[]>(
      `UPDATE archive."archive_permissions" p SET "revokedAt" = now(), "revokedByUserId" = p."grantedByUserId"
      ${COPIED_ADMIN_RULES}
      RETURNING p."id"`,
      companyId, tenantId, adminRoleId,
    );

    summary.rootGrantsAdded += added.length;
    summary.snapshotRulesRevoked += revokedSnapshot.length;
    summary.copiedAdminRulesRevoked += revokedCopies.length;
  }

  return summary;
}
