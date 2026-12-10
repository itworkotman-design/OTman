import type { ArchiveContextInput, ArchiveItem } from "@customprojects/custom-archive";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { assignFileToSection, createContentSection } from "@/lib/docArchive/contentSections";
import { getFileDescriptionsMap, setFileDescription } from "@/lib/docArchive/fileDescriptions";
import { moveItemToFolder } from "@/lib/docArchive/moveItem";
import { clearDeletedEntity } from "@/lib/docArchive/resetArchiveEntity";
import {
  AccountingPeopleError,
  getAccountingPerson,
  updateAccountingPerson,
  type AccountingPerson,
  type AccountingPersonInput,
} from "@/lib/integrations/accounting/peopleClient";
import { contactFromTextFields } from "./match";

// Links a person in OtmanAccounting to their one Archive item (ArchivePersonLink), from the Archive "People" page.
//
// 1. The link is made first (both ids are unique, so a person or item can't be linked twice).
// 2. Other items of the same person are merged into it: their files are copied into a new Files section on the item
//    (the link's contracts section; descriptions kept), their reminders and due / expiry dates move over when the item
//    has none, and they go to Recoverable. A copy that fails leaves that item as it was.
// 3. An item that isn't in one of the people folders yet moves to the employee / partner folder (or the "stopped
//    working" one for someone inactive), when that folder is set.
// 4. The email and fødselsnummer typed into the items' text fields are copied to Accounting where it has none. The
//    text fields stay until the Person card replaces them.
// Steps 2–4 don't undo the link when they fail: each problem comes back as a note to show.

export type LinkPersonInput = { accountingPersonId: string; mainItemId: string; mergeItemIds: string[] };
export type LinkPersonResult =
  | { ok: true; notes: string[] }
  | { ok: false; status: 400 | 404 | 409; reason: string; message: string };

const refuse = (status: 400 | 404 | 409, reason: string, message: string): LinkPersonResult => ({ ok: false, status, reason, message });

/** Copies every file of one item into a section of another. Throws with the file's name when one can't be copied. */
async function copyFiles(ctx: ArchiveContextInput, from: ArchiveItem, toItemId: string, sectionId: string): Promise<number> {
  const listed = await archive.listFilesForItem(ctx, from.id);
  if (!listed.ok) throw new Error(listed.error.message);
  const descriptions = await getFileDescriptionsMap(listed.value.map((f) => f.id));
  for (const file of listed.value) {
    const download = await archive.downloadFile(ctx, file.id);
    if (!download.ok) throw new Error(`${file.originalFileName}: ${download.error.message}`);
    const upload = await archive.uploadFile(ctx, {
      archiveItemId: toItemId,
      originalFileName: file.originalFileName,
      mimeType: file.mimeType,
      content: download.value.content,
    });
    if (!upload.ok) throw new Error(`${file.originalFileName}: ${upload.error.message}`);
    await assignFileToSection(ctx.companyId, ctx.tenantId, upload.value.id, sectionId);
    const description = descriptions.get(file.id);
    if (description) await setFileDescription(ctx.companyId, ctx.tenantId, upload.value.id, description);
  }
  return listed.value.length;
}

/** Merges one item into the person's item (step 2). Returns the notes to show. */
async function mergeItem(ctx: ArchiveContextInput, from: ArchiveItem, into: ArchiveItem, sectionId: string): Promise<string[]> {
  try {
    await copyFiles(ctx, from, into.id, sectionId);
  } catch (error) {
    const why = error instanceof Error ? error.message : "unknown error";
    return [`Copying the files from "${from.name}" stopped (${why}). "${from.name}" was left as it was.`];
  }

  const notes: string[] = [];
  await prisma.archiveReminder.updateMany({
    where: { companyId: ctx.companyId, tenantId: ctx.tenantId, entityKind: "ITEM", entityId: from.id },
    data: { entityId: into.id },
  });
  const dueAt = into.dueAt ?? from.dueAt;
  const expiresAt = into.expiresAt ?? from.expiresAt;
  if (dueAt !== into.dueAt || expiresAt !== into.expiresAt) {
    const dates = await archive.setItemDates(ctx, into.id, { dueAt: dueAt?.toISOString() ?? null, expiresAt: expiresAt?.toISOString() ?? null });
    if (!dates.ok) notes.push(`The dates from "${from.name}" couldn't be moved over.`);
  }
  const deleted = await archive.softDeleteItem(ctx, from.id);
  if (deleted.ok) await clearDeletedEntity(ctx, "item", from.id);
  else notes.push(`"${from.name}" was copied but couldn't be deleted. Delete it by hand.`);
  return notes;
}

/** Copies the email and fødselsnummer from the items' text fields to Accounting where it has none (step 4). */
async function copyContact(ctx: ArchiveContextInput, person: AccountingPerson, itemIds: string[]): Promise<string[]> {
  const fields = await prisma.archiveItemTextField.findMany({
    where: { companyId: ctx.companyId, tenantId: ctx.tenantId, itemId: { in: itemIds } },
    select: { itemId: true, label: true, value: true, order: true },
  });
  // The person's own item first, then the merged ones in the order given.
  fields.sort((a, b) => itemIds.indexOf(a.itemId) - itemIds.indexOf(b.itemId) || a.order - b.order);
  const found = contactFromTextFields(fields);

  const notes: string[] = [];
  const change: AccountingPersonInput = {};
  if (found.email && !person.email) change.email = found.email;
  else if (found.email && person.email && found.email.toLowerCase() !== person.email.toLowerCase()) {
    notes.push("The email in Archive differs from the one in Accounting. Accounting's is kept.");
  }
  if (found.nationalId && person.type === "EMPLOYEE") {
    if (!person.nationalId) change.nationalId = found.nationalId;
    else if (found.nationalId !== person.nationalId) notes.push("The fødselsnummer in Archive differs from the one in Accounting. Accounting's is kept.");
  }
  if (!Object.keys(change).length) return notes;

  try {
    await updateAccountingPerson(person.id, change, ctx.userId);
  } catch (error) {
    if (!(error instanceof AccountingPeopleError)) throw error;
    notes.push(`The ${change.nationalId ? "fødselsnummer" : "email"} wasn't copied to Accounting: ${error.message}`);
    // A fødselsnummer Accounting refuses (mistyped, or someone else's) mustn't keep the email from being copied.
    if (change.nationalId && change.email) {
      try {
        await updateAccountingPerson(person.id, { email: change.email }, ctx.userId);
      } catch (retry) {
        if (!(retry instanceof AccountingPeopleError)) throw retry;
        notes.push(`The email wasn't copied to Accounting either: ${retry.message}`);
      }
    }
  }
  return notes;
}

/** Steps 1–4 above. Throws AccountingPeopleError when the accounting app can't be reached before anything is done. */
export async function linkPerson(ctx: ArchiveContextInput, input: LinkPersonInput): Promise<LinkPersonResult> {
  const { companyId, tenantId, userId } = ctx;
  const mergeIds = input.mergeItemIds;
  if (mergeIds.includes(input.mainItemId) || new Set(mergeIds).size !== mergeIds.length) {
    return refuse(400, "INVALID_INPUT", "Each item can be picked once.");
  }

  let person: AccountingPerson;
  try {
    person = await getAccountingPerson(input.accountingPersonId, userId);
  } catch (error) {
    if (error instanceof AccountingPeopleError && error.reason === "PERSON_NOT_FOUND") return refuse(404, "PERSON_NOT_FOUND", "That person isn't in Accounting any more.");
    throw error;
  }

  const items: ArchiveItem[] = [];
  for (const id of [input.mainItemId, ...mergeIds]) {
    const read = await archive.readItem(ctx, id);
    if (!read.ok) return refuse(404, "ITEM_NOT_FOUND", "One of the items is gone, or you can't open it.");
    items.push(read.value);
  }
  const [main, ...merged] = items;

  const taken = await prisma.archivePersonLink.findFirst({
    where: { OR: [{ accountingPersonId: person.id }, { itemId: { in: items.map((i) => i.id) } }] },
    select: { accountingPersonId: true },
  });
  if (taken) {
    return refuse(409, "ALREADY_LINKED", taken.accountingPersonId === person.id ? `${person.name} is already linked.` : "One of the items is already linked to someone else.");
  }

  let linkId: string;
  try {
    linkId = (await prisma.archivePersonLink.create({ data: { companyId, tenantId, itemId: main.id, accountingPersonId: person.id, createdByUserId: userId } })).id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return refuse(409, "ALREADY_LINKED", "Someone linked this a moment ago.");
    throw error;
  }

  const notes: string[] = [];
  // Read before merging: the merged items' text fields are copied too.
  const contactItemIds = items.map((i) => i.id);

  if (merged.length) {
    const section = await createContentSection(companyId, tenantId, main.id, "FILES");
    await prisma.archivePersonLink.update({ where: { id: linkId }, data: { contractsSectionId: section.id } });
    let current = main;
    for (const item of merged) {
      notes.push(...(await mergeItem(ctx, item, current, section.id)));
      const reread = await archive.readItem(ctx, main.id);
      if (reread.ok) current = reread.value;
    }
  }

  const folders = await prisma.archivePeopleFolders.findUnique({ where: { companyId } });
  const peopleFolderIds = [folders?.employeeFolderId, folders?.partnerFolderId, folders?.inactiveFolderId].filter(Boolean);
  const target = !person.active ? folders?.inactiveFolderId : person.type === "EMPLOYEE" ? folders?.employeeFolderId : folders?.partnerFolderId;
  if (target && !peopleFolderIds.includes(main.folderId)) {
    const moved = await moveItemToFolder(ctx, main.id, target);
    if (!moved.ok) notes.push(`"${main.name}" couldn't be moved to the people folder. Move it by hand.`);
  }

  notes.push(...(await copyContact(ctx, person, contactItemIds)));
  return { ok: true, notes };
}
