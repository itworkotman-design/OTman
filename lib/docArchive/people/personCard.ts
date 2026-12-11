import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { getItemCodes } from "@/lib/docArchive/folderCodes";
import {
  getAccountingPerson,
  updateAccountingPerson,
  type AccountingPerson,
  type AccountingPersonInput,
} from "@/lib/integrations/accounting/peopleClient";
import { plannedItemChanges, syncLinkedItem } from "./sync";

// The Person card on a linked Archive item (GET/PATCH /api/archive/items/:id/person). The details live in
// OtmanAccounting only: they're read from it each time and saved straight to it, so a change on either side shows on
// the other at once. The fødselsnummer is masked unless the caller may see it (the route decides: archive admins).
// Opening or saving the card also puts the item in step with the person (sync.ts): its name, and its people folder.

export type PersonCard = {
  person: AccountingPerson;
  nationalIdMasked: boolean;
  /** The item was renamed or moved to fit the person: the page should load it again. */
  itemChanged: boolean;
  /** Its new address after a move (its display code changes); null when it didn't move or this user can't see it now. */
  itemPath: string | null;
};

/** "05019312345" → "050193 *****": the birth date only. */
export function maskNationalId(nationalId: string | null): string | null {
  return nationalId ? `${nationalId.slice(0, 6)} *****` : null;
}

/** The link for an item this user can open, or null. */
async function openLink(ctx: ArchiveContextInput, itemId: string) {
  const link = await prisma.archivePersonLink.findUnique({ where: { itemId } });
  if (!link || link.companyId !== ctx.companyId) return null;
  const read = await archive.readItem(ctx, itemId);
  if (!read.ok) return null;
  return { link, item: read.value };
}

function card(person: AccountingPerson, reveal: boolean, itemChanged: boolean, itemPath: string | null): PersonCard {
  const masked = !reveal && !!person.nationalId;
  return { person: masked ? { ...person, nationalId: maskNationalId(person.nationalId) } : person, nationalIdMasked: masked, itemChanged, itemPath };
}

/** The item's address after it moved, as this user sees it; null when they can't open it any more. */
async function pathAfterMove(ctx: ArchiveContextInput, itemId: string): Promise<string | null> {
  const read = await archive.readItem(ctx, itemId);
  if (!read.ok) return null;
  const codes = await getItemCodes(ctx.companyId, ctx.tenantId, [{ id: itemId, folderId: read.value.folderId }]);
  const code = codes.get(itemId);
  return code ? `/dashboard/archive/${code.split(".").join("/")}` : null;
}

/** The card for an item; null when it isn't linked or this user can't open it. Throws AccountingPeopleError. */
export async function loadPersonCard(ctx: ArchiveContextInput, itemId: string, opts: { reveal: boolean }): Promise<PersonCard | null> {
  const opened = await openLink(ctx, itemId);
  if (!opened) return null;
  const person = await getAccountingPerson(opened.link.accountingPersonId, ctx.userId);

  // Accounting may have changed the person while Otman wasn't told (it was down): fix the item now.
  const folders = await prisma.archivePeopleFolders.findUnique({ where: { companyId: ctx.companyId } });
  const plan = plannedItemChanges(person, opened.item, folders);
  let itemChanged = false;
  let itemPath: string | null = null;
  if (plan.name || plan.folderId) {
    const synced = await syncLinkedItem(opened.link, person, [ctx.userId]);
    itemChanged = synced.renamed || synced.moved;
    if (synced.moved) itemPath = await pathAfterMove(ctx, itemId);
  }
  return card(person, opts.reveal, itemChanged, itemPath);
}

/** Saves the details given in Accounting and puts the item in step. Null when not linked / not openable. */
export async function savePersonCard(ctx: ArchiveContextInput, itemId: string, input: AccountingPersonInput): Promise<PersonCard | null> {
  const opened = await openLink(ctx, itemId);
  if (!opened) return null;
  const person = await updateAccountingPerson(opened.link.accountingPersonId, input, ctx.userId);
  const synced = await syncLinkedItem(opened.link, person, [ctx.userId]);
  return card(person, false, synced.renamed || synced.moved, synced.moved ? await pathAfterMove(ctx, itemId) : null);
}
