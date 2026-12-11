import type { ArchiveContextInput, ArchiveItem } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { assignOrphanFiles } from "@/lib/docArchive/contentSections";
import { getContentSectionLabel } from "@/lib/docArchive/contentSectionLabels";
import { getFileDescriptionsMap } from "@/lib/docArchive/fileDescriptions";
import { getItemCodes } from "@/lib/docArchive/folderCodes";
import { archiveActors, asFirstAllowed } from "./sync";

// The files on a person's linked Archive item, for their page in OtmanAccounting
// (GET /api/integrations/accounting/people/:personId/files[/:fileId]). Accounting's Finance users see them whether or
// not they have access in Archive, so they're read as the one who made the link (or an owner / admin: sync.ts). Only
// the files of that one item are ever given out.

export type LinkedPersonFile = { id: string; name: string; mimeType: string; sizeBytes: number; createdAt: string; description: string | null };
export type LinkedPersonFiles = {
  item: { id: string; name: string; path: string };
  /** In the item's order; a file whose section is gone is under "Other files" (id null), last. */
  sections: { id: string | null; label: string; files: LinkedPersonFile[] }[];
};

/** The person's link and item, read as someone allowed to. Null when not linked (in this company) or the item is gone. */
async function openLinkedItem(companyId: string, accountingPersonId: string) {
  const link = await prisma.archivePersonLink.findUnique({ where: { accountingPersonId } });
  if (!link || link.companyId !== companyId) return null;
  const actors = await archiveActors(companyId, [link.createdByUserId]);
  const opened = await asFirstAllowed(actors, async (ctx): Promise<{ ctx: ArchiveContextInput; item: ArchiveItem } | null> => {
    const read = await archive.readItem(ctx, link.itemId);
    return read.ok ? { ctx, item: read.value } : null;
  });
  return opened ? { link, ...opened } : null;
}

export async function listLinkedPersonFiles(companyId: string, accountingPersonId: string): Promise<LinkedPersonFiles | null> {
  const opened = await openLinkedItem(companyId, accountingPersonId);
  if (!opened) return null;
  const { link, ctx, item } = opened;

  const listed = await archive.listFilesForItem(ctx, item.id);
  if (!listed.ok) return null;
  const files = listed.value;
  const [sectionOf, descriptions, codes, sections] = await Promise.all([
    assignOrphanFiles(link.companyId, link.tenantId, item.id, files.map((f) => ({ id: f.id, mimeType: f.mimeType }))),
    getFileDescriptionsMap(files.map((f) => f.id)),
    getItemCodes(link.companyId, link.tenantId, [{ id: item.id, folderId: item.folderId }]),
    prisma.archiveItemContentSection.findMany({
      where: { itemId: item.id, deletedAt: null, type: { in: ["FILES", "IMAGES"] } },
      orderBy: { position: "asc" },
      select: { id: true, type: true },
    }),
  ]);

  const toFile = (f: (typeof files)[number]): LinkedPersonFile => ({
    id: f.id,
    name: f.originalFileName,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
    createdAt: new Date(f.createdAt).toISOString(),
    description: descriptions.get(f.id) ?? null,
  });
  const label = (s: (typeof sections)[number]) =>
    s.id === link.contractsSectionId ? "Contracts" : s.id === link.documentsSectionId ? "Documents" : getContentSectionLabel(s.type, "en").name;

  const sectionIds = new Set(sections.map((s) => s.id));
  const result: LinkedPersonFiles["sections"] = sections
    .map((s) => ({ id: s.id as string | null, label: label(s), files: files.filter((f) => sectionOf.get(f.id) === s.id).map(toFile) }))
    .filter((s) => s.files.length > 0);
  const loose = files.filter((f) => !sectionIds.has(sectionOf.get(f.id) ?? ""));
  if (loose.length) result.push({ id: null, label: "Other files", files: loose.map(toFile) });

  const code = codes.get(item.id) ?? "?";
  return { item: { id: item.id, name: item.name, path: `/dashboard/archive/${code.split(".").join("/")}` }, sections: result };
}

/** One file of the person's item, or null when it isn't on that item (or the person isn't linked). */
export async function readLinkedPersonFile(
  companyId: string,
  accountingPersonId: string,
  fileId: string,
): Promise<{ fileName: string; mimeType: string; sizeBytes: number; content: Uint8Array } | null> {
  const opened = await openLinkedItem(companyId, accountingPersonId);
  if (!opened) return null;
  const listed = await archive.listFilesForItem(opened.ctx, opened.item.id);
  if (!listed.ok || !listed.value.some((f) => f.id === fileId)) return null;
  const download = await archive.downloadFile(opened.ctx, fileId);
  if (!download.ok) return null;
  const { file, content } = download.value;
  return { fileName: file.originalFileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, content };
}
