import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { moveItemToFolder } from "@/lib/docArchive/moveItem";
import { canAccessArchive } from "@/lib/users/access";
import type { AccountingPerson } from "@/lib/integrations/accounting/peopleClient";

// Keeps a person's linked Archive item in step with them in OtmanAccounting (ArchivePersonLink): the item is named
// after the person, and sits in the employee / partner folder, or the stopped-working one once they're inactive
// (ArchivePeopleFolders). An item someone put outside the three people folders stays where it is.
//
// Runs when Accounting says a person changed (POST /api/integrations/accounting/people/:id/sync), when the Person card
// is opened or saved, and when the item is renamed. There may be no signed-in user (Accounting's call), so the changes
// are made as the first of these who is allowed to: the user asked for, the one who made the link, the company's
// owners, then its admins.

export type PeopleFolderIds = { employeeFolderId: string | null; partnerFolderId: string | null; inactiveFolderId: string | null };
export type LinkRef = { companyId: string; tenantId: string; itemId: string; createdByUserId: string };
type PersonState = Pick<AccountingPerson, "name" | "type" | "active">;

/** What to change on the item so it fits the person: a new name and/or folder, null for no change. Pure. */
export function plannedItemChanges(
  person: PersonState,
  item: { name: string; folderId: string },
  folders: PeopleFolderIds | null,
): { name: string | null; folderId: string | null } {
  const name = person.name.trim();
  const target = !folders
    ? null
    : !person.active
      ? folders.inactiveFolderId
      : person.type === "EMPLOYEE"
        ? folders.employeeFolderId
        : folders.partnerFolderId;
  const peopleFolders = folders ? [folders.employeeFolderId, folders.partnerFolderId, folders.inactiveFolderId] : [];
  const move = !!target && target !== item.folderId && peopleFolders.includes(item.folderId);
  return { name: name && name !== item.name ? name : null, folderId: move ? target : null };
}

/**
 * Archive contexts for the active members who may stand in: the users asked for (in that order), then owners, then
 * admins. Members without archive access are left out.
 */
export async function archiveActors(companyId: string, preferred: (string | null | undefined)[]): Promise<ArchiveContextInput[]> {
  const asked = [...new Set(preferred.filter((id): id is string => !!id))];
  const members = await prisma.membership.findMany({
    where: { companyId, status: "ACTIVE", OR: [{ userId: { in: asked } }, { role: { in: ["OWNER", "ADMIN"] } }] },
    select: { userId: true, role: true, permissions: { select: { permission: true } } },
  });
  const rank = (m: (typeof members)[number]) => {
    const i = asked.indexOf(m.userId);
    return i >= 0 ? i : asked.length + (m.role === "OWNER" ? 0 : 1);
  };
  return members
    .filter((m) => canAccessArchive(m.role, m.permissions.map((p) => p.permission)))
    .sort((a, b) => rank(a) - rank(b))
    .map((m) => ({ userId: m.userId, companyId, tenantId: companyId, archiveModuleAccess: true }));
}

/** The first actor `op` succeeds for, or null when none could. */
export async function asFirstAllowed<T>(actors: ArchiveContextInput[], op: (ctx: ArchiveContextInput) => Promise<T | null>): Promise<T | null> {
  for (const ctx of actors) {
    const result = await op(ctx);
    if (result !== null) return result;
  }
  return null;
}

export type SyncResult = { ok: boolean; renamed: boolean; moved: boolean };

/** Renames / moves the linked item to fit the person. `ok: false` when no one could open the item. */
export async function syncLinkedItem(link: LinkRef, person: PersonState, preferredUserIds: (string | null | undefined)[]): Promise<SyncResult> {
  const actors = await archiveActors(link.companyId, [...preferredUserIds, link.createdByUserId]);
  const item = await asFirstAllowed(actors, async (ctx) => {
    const read = await archive.readItem(ctx, link.itemId);
    return read.ok ? read.value : null;
  });
  if (!item) return { ok: false, renamed: false, moved: false };

  const folders = await prisma.archivePeopleFolders.findUnique({ where: { companyId: link.companyId } });
  const plan = plannedItemChanges(person, item, folders);

  let renamed = false;
  if (plan.name) {
    const name = plan.name;
    renamed = !!(await asFirstAllowed(actors, async (ctx) => ((await archive.renameItem(ctx, link.itemId, { name })).ok ? true : null)));
  }
  let moved = false;
  if (plan.folderId) {
    const folderId = plan.folderId;
    moved = !!(await asFirstAllowed(actors, async (ctx) => ((await moveItemToFolder(ctx, link.itemId, folderId)).ok ? true : null)));
  }
  return { ok: true, renamed, moved };
}
