import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";

// The folders people's Archive items go to (ArchivePeopleFolders): new employees, new partners, and people who have
// stopped working. Set on the Archive "People" page.

export type PeopleFolderKey = "employee" | "partner" | "inactive";

const COLUMN: Record<PeopleFolderKey, "employeeFolderId" | "partnerFolderId" | "inactiveFolderId"> = {
  employee: "employeeFolderId",
  partner: "partnerFolderId",
  inactive: "inactiveFolderId",
};

export function isPeopleFolderKey(value: unknown): value is PeopleFolderKey {
  return value === "employee" || value === "partner" || value === "inactive";
}

/** Sets one of the three folders. False when the folder is gone or this user can't open it. */
export async function setPeopleFolder(ctx: ArchiveContextInput, key: PeopleFolderKey, folderId: string): Promise<boolean> {
  const folder = await archive.readFolder(ctx, folderId);
  if (!folder.ok) return false;
  await prisma.archivePeopleFolders.upsert({
    where: { companyId: ctx.companyId },
    create: { companyId: ctx.companyId, tenantId: ctx.tenantId, [COLUMN[key]]: folderId },
    update: { [COLUMN[key]]: folderId },
  });
  return true;
}
