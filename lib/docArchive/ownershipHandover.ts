import { prisma } from "@/lib/db";
import { archivePrisma } from "@/lib/docArchive/client";
import { ARCHIVE_DEFAULT_ADMIN_ACTIONS } from "@/lib/docArchive/context";

// Ownership follows Admin status: when someone stops being an Archive Admin
// (demoted, Archive access disabled, or gone from the company), every folder
// and item they own is handed to the company OWNER (product decision). For
// each handed-over target:
//   - ownerUserId becomes the company owner (+ an owner_changed event, same
//     shape the package's own setFolderOwner/setItemOwner writes);
//   - the new owner gets the full default bundle as explicit user rules, so
//     they have access even where a frozen Admin list doesn't include them;
//   - the previous owner's own allow rules there are revoked — they keep
//     only what's shared with them some other way, like any Viewer.
// Called by roleSync.ts. Raw SQL in one transaction because it runs without
// a request context (triggered by whoever edits the person in User
// Management), same precedent as setArchiveRoleAssignment in tenantRoles.ts.

type MembershipRow = { userId: string; role: string; createdAt: Date };

// The longest-standing company OWNER other than the person losing ownership.
export function pickCompanyOwner(memberships: MembershipRow[], excludeUserId: string): string | null {
  const owners = memberships
    .filter((m) => m.role === "OWNER" && m.userId !== excludeUserId)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return owners[0]?.userId ?? null;
}

type RawClient = {
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T>;
  $transaction<T>(fn: (tx: RawClient) => Promise<T>): Promise<T>;
};
const db = archivePrisma as unknown as RawClient;

export type OwnershipHandoverResult = { newOwnerUserId: string | null; folders: number; items: number };

export async function handOverArchiveOwnership(companyId: string, tenantId: string, fromUserId: string): Promise<OwnershipHandoverResult> {
  const memberships = await prisma.membership.findMany({
    where: { companyId, status: "ACTIVE", role: "OWNER" },
    select: { userId: true, role: true, createdAt: true },
  });
  const newOwnerUserId = pickCompanyOwner(memberships, fromUserId);
  // No other owner to hand to (e.g. the only company OWNER lost Archive
  // Admin themselves) — leave ownership where it is.
  if (!newOwnerUserId) return { newOwnerUserId: null, folders: 0, items: 0 };

  return db.$transaction(async (tx) => {
    const folders = await tx.$queryRawUnsafe<{ id: string }[]>(
      `UPDATE archive."archive_folders" SET "ownerUserId" = $4, "updatedByUserId" = $4, "updatedAt" = now()
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "ownerUserId" = $3
       RETURNING "id"::text AS "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId,
    );
    const items = await tx.$queryRawUnsafe<{ id: string }[]>(
      `UPDATE archive."archive_items" SET "ownerUserId" = $4, "updatedByUserId" = $4, "updatedAt" = now()
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "ownerUserId" = $3
       RETURNING "id"::text AS "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId,
    );
    const folderIds = folders.map((row) => row.id);
    const itemIds = items.map((row) => row.id);
    if (folderIds.length === 0 && itemIds.length === 0) return { newOwnerUserId, folders: 0, items: 0 };

    const onTargets = `(("targetType" = 'folder' AND "targetId" = ANY($5::text[])) OR ("targetType" = 'item' AND "targetId" = ANY($6::text[])))`;
    const targets = `(SELECT 'folder' AS "type", unnest($5::text[]) AS "id" UNION ALL SELECT 'item', unnest($6::text[]))`;

    // Previous owner's own grants on what they owned.
    await tx.$queryRawUnsafe(
      `UPDATE archive."archive_permissions" SET "revokedAt" = now(), "revokedByUserId" = $4
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "subjectType" = 'user' AND "subjectId" = $3
         AND "effect" = 'allow' AND "revokedAt" IS NULL AND ${onTargets}
       RETURNING "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId, folderIds, itemIds,
    );
    // New owner: replace whatever rules they had for these actions (a block
    // included) with a full allow.
    await tx.$queryRawUnsafe(
      `UPDATE archive."archive_permissions" SET "revokedAt" = now(), "revokedByUserId" = $4
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "subjectType" = 'user' AND "subjectId" = $4
         AND "action" = ANY($7::text[]) AND "revokedAt" IS NULL AND ${onTargets}
         -- references $3 only so every passed parameter is typed; always true.
         AND $3::text IS NOT NULL
       RETURNING "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId, folderIds, itemIds, ARCHIVE_DEFAULT_ADMIN_ACTIONS,
    );
    await tx.$queryRawUnsafe(
      `INSERT INTO archive."archive_permissions"
         ("id", "companyId", "tenantId", "targetType", "targetId", "subjectType", "subjectId", "action", "effect", "grantedByUserId")
       SELECT gen_random_uuid(), $1, $2, t."type", t."id", 'user', $4, a."action", 'allow', $4
       FROM ${targets} t CROSS JOIN unnest($7::text[]) AS a("action")
       -- references $3 only so every passed parameter is typed (Postgres
       -- rejects an unreferenced one); always true.
       WHERE $3::text IS NOT NULL
       ON CONFLICT DO NOTHING
       RETURNING "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId, folderIds, itemIds, ARCHIVE_DEFAULT_ADMIN_ACTIONS,
    );
    await tx.$queryRawUnsafe(
      `INSERT INTO archive."archive_events" ("id", "companyId", "tenantId", "actorUserId", "action", "targetType", "targetId", "payload")
       SELECT gen_random_uuid(), $1, $2, $4, 'archive.' || t."type" || '.owner_changed', t."type", t."id",
         jsonb_build_object(
           'previousValue', jsonb_build_object('ownerUserId', $3::text),
           'newValue', jsonb_build_object('ownerUserId', $4::text),
           'reason', 'previous_owner_lost_archive_admin'
         )
       FROM ${targets} t
       RETURNING "id"`,
      companyId, tenantId, fromUserId, newOwnerUserId, folderIds, itemIds,
    );

    return { newOwnerUserId, folders: folderIds.length, items: itemIds.length };
  });
}
