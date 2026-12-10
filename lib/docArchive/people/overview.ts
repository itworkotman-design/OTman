import { prisma } from "@/lib/db";
import { archiveTreeDb as db } from "@/lib/docArchive/archiveTreeScope";
import { getViewableFolderIds } from "@/lib/docArchive/folderStats";
import { getItemCodes } from "@/lib/docArchive/folderCodes";
import { listAccountingPeople, type AccountingPerson } from "@/lib/integrations/accounting/peopleClient";
import { suggestItems, type NameMatch } from "./match";

// What the Archive "People" page shows (app/(User)/dashboard/archive/people): the folders people's items go to, the
// people in OtmanAccounting already linked to their item, the ones with items that look like theirs, and the rest.
// Only folders and items this user can view are listed (same rule as the archive search: an item is visible when its
// folder is).

export type PeopleFolderRef = { id: string; path: string };
export type PeopleItemRef = { id: string; name: string; folderId: string; folderPath: string; href: string };
export type PeoplePersonRef = Pick<AccountingPerson, "id" | "name" | "type" | "active">;

export type PeopleOverview = {
  folders: { employee: PeopleFolderRef | null; partner: PeopleFolderRef | null; inactive: PeopleFolderRef | null };
  /** Item null: the linked item was deleted, or this user can't view it. */
  linked: { linkId: string; person: PeoplePersonRef; item: PeopleItemRef | null }[];
  toLink: { person: PeoplePersonRef; suggestions: (PeopleItemRef & { match: NameMatch })[] }[];
  notInArchive: PeoplePersonRef[];
  /** Items not linked to anyone, for linking someone by hand. */
  unlinkedItems: PeopleItemRef[];
};

type FolderRow = { id: string; name: string; parentFolderId: string | null };
type ItemRow = { id: string; name: string; folderId: string };

export type VisibleTree = {
  folderPath: (folderId: string) => string | null;
  items: PeopleItemRef[];
};

/** Every folder path and active item this user can view, with each item's page address. */
export async function loadVisibleTree(companyId: string, tenantId: string, userId: string): Promise<VisibleTree> {
  const [folders, items] = await Promise.all([
    db.$queryRawUnsafe<FolderRow[]>(
      `SELECT "id", "name", "parentFolderId" FROM archive."archive_folders"
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "deletedAt" IS NULL`,
      companyId,
      tenantId,
    ),
    db.$queryRawUnsafe<ItemRow[]>(
      `SELECT "id", "name", "folderId" FROM archive."archive_items"
       WHERE "companyId" = $1 AND "tenantId" = $2 AND "deletedAt" IS NULL AND "status" = 'active'`,
      companyId,
      tenantId,
    ),
  ]);

  const byId = new Map(folders.map((f) => [f.id, f]));
  const paths = new Map<string, string | null>();
  // A folder under a deleted one has no path (its chain breaks): it isn't shown.
  const pathOf = (id: string, depth = 0): string | null => {
    if (paths.has(id)) return paths.get(id)!;
    const folder = byId.get(id);
    let path: string | null = null;
    if (folder && depth < 64) {
      const parent = folder.parentFolderId ? pathOf(folder.parentFolderId, depth + 1) : "";
      path = parent === null ? null : parent ? `${parent} / ${folder.name}` : folder.name;
    }
    paths.set(id, path);
    return path;
  };

  const viewable = await getViewableFolderIds(companyId, tenantId, userId, folders.map((f) => f.id));
  const folderPath = (id: string) => (viewable.has(id) ? pathOf(id) : null);
  const visible = items.filter((i) => folderPath(i.folderId) !== null);
  const codes = await getItemCodes(companyId, tenantId, visible);
  return {
    folderPath,
    items: visible
      .map((i) => ({
        id: i.id,
        name: i.name,
        folderId: i.folderId,
        folderPath: folderPath(i.folderId)!,
        href: `/dashboard/archive/${(codes.get(i.id) ?? "?").split(".").join("/")}`,
      }))
      .sort((a, b) => a.folderPath.localeCompare(b.folderPath, "nb") || a.name.localeCompare(b.name, "nb")),
  };
}

/** The folder settings row's folders, with their paths (null when unset, deleted or not viewable). */
export async function loadPeopleFolders(companyId: string, folderPath: (id: string) => string | null): Promise<PeopleOverview["folders"]> {
  const row = await prisma.archivePeopleFolders.findUnique({ where: { companyId } });
  const ref = (id: string | null | undefined): PeopleFolderRef | null => {
    const path = id ? folderPath(id) : null;
    return id && path ? { id, path } : null;
  };
  return { employee: ref(row?.employeeFolderId), partner: ref(row?.partnerFolderId), inactive: ref(row?.inactiveFolderId) };
}

const personRef = (p: AccountingPerson): PeoplePersonRef => ({ id: p.id, name: p.name, type: p.type, active: p.active });

/** Everything the People page shows. Throws AccountingPeopleError when the accounting app can't be reached. */
export async function loadPeopleOverview(companyId: string, tenantId: string, userId: string): Promise<PeopleOverview> {
  const [people, links, tree] = await Promise.all([
    listAccountingPeople({}, userId),
    prisma.archivePersonLink.findMany({ where: { companyId }, select: { id: true, itemId: true, accountingPersonId: true } }),
    loadVisibleTree(companyId, tenantId, userId),
  ]);
  const folders = await loadPeopleFolders(companyId, tree.folderPath);

  const itemById = new Map(tree.items.map((i) => [i.id, i]));
  const linkByPerson = new Map(links.map((l) => [l.accountingPersonId, l]));
  const linkedItemIds = new Set(links.map((l) => l.itemId));
  const unlinkedItems = tree.items.filter((i) => !linkedItemIds.has(i.id));
  // An item already in one of the people folders is listed first: it's the one the others are merged into.
  const peopleFolderIds = new Set([folders.employee?.id, folders.partner?.id, folders.inactive?.id].filter(Boolean));

  const overview: PeopleOverview = { folders, linked: [], toLink: [], notInArchive: [], unlinkedItems };
  for (const person of people) {
    const link = linkByPerson.get(person.id);
    if (link) {
      overview.linked.push({ linkId: link.id, person: personRef(person), item: itemById.get(link.itemId) ?? null });
      continue;
    }
    const suggestions = suggestItems(person.name, unlinkedItems).sort(
      (a, b) => Number(peopleFolderIds.has(b.folderId)) - Number(peopleFolderIds.has(a.folderId)),
    );
    if (suggestions.length) overview.toLink.push({ person: personRef(person), suggestions });
    else overview.notInArchive.push(personRef(person));
  }
  return overview;
}
