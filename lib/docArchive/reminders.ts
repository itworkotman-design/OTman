import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { Prisma, type ArchiveReminderEntityKind, type RecurrenceType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { archive, archivePrisma } from "@/lib/docArchive/client";
import { getActiveArchiveAdminUserIds } from "@/lib/docArchive/tenantRoles";
import { addDaysIso, getOsloDateKey } from "@/lib/dates/isoDate";
import {
  entityDueDate,
  isOccurrenceStillValid,
  legacyRemindersFor,
  reminderNextDate,
  reminderOccurrenceDates,
  SNOOZE_DAYS,
  type ReminderInput,
  type ReminderRecipients,
  type ReminderRule,
} from "@/lib/docArchive/reminderSchedule";

// Archive reminders (ArchiveReminder, many per folder/item) — CRUD, the
// per-date occurrence backlog the dashboard Reminders widget shows, and
// keeping the entity's own single dueAt (the archive package's Overdue /
// Due soon badges + search filters) pointed at its earliest open reminder.
// The pure rules are in reminderSchedule.ts.

export type EntityKind = "item" | "folder";

const toDbKind = (kind: EntityKind): ArchiveReminderEntityKind => (kind === "item" ? "ITEM" : "FOLDER");

export type ArchiveReminderView = {
  id: string;
  description: string;
  recurrenceType: RecurrenceType | null;
  recurrenceConfig: unknown;
  onceDate: string | null;
  completedAt: string | null;
  // Next date it needs attention (null: done / never matches again).
  nextDate: string | null;
  // Empty both = every archive admin.
  recipientUserIds: string[];
  recipientRoleIds: string[];
};

// ---- archive DB access -----------------------------------------------------

// archivePrisma is typed as the package's narrow internal contract but is a
// real PrismaClient at runtime — same local-type-cast workaround as
// folderStats.ts / runArchiveRetentionSweep.ts.
type ArchiveEntityRow = {
  id: string;
  companyId: string;
  tenantId: string;
  dueAt: Date | null;
  expiresAt: Date | null;
  createdByUserId: string;
  deletedAt: Date | null;
};
type EntitySelect = { id: true; companyId: true; tenantId: true; dueAt: true; expiresAt: true; createdByUserId: true; deletedAt: true };
type EntityWhere = { id?: { in: string[] }; companyId?: string; deletedAt?: null; OR?: Array<{ dueAt?: { not: null }; expiresAt?: { not: null } }> };
type ArchiveEntityQueryClient = {
  archiveFolder: { findMany(args: { where: EntityWhere; select: EntitySelect }): Promise<ArchiveEntityRow[]> };
  archiveItem: { findMany(args: { where: EntityWhere; select: EntitySelect }): Promise<ArchiveEntityRow[]> };
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T>;
};
const db = archivePrisma as unknown as ArchiveEntityQueryClient;
const ENTITY_SELECT: EntitySelect = { id: true, companyId: true, tenantId: true, dueAt: true, expiresAt: true, createdByUserId: true, deletedAt: true };

async function findEntities(kind: EntityKind, where: EntityWhere): Promise<ArchiveEntityRow[]> {
  return kind === "item"
    ? db.archiveItem.findMany({ where, select: ENTITY_SELECT })
    : db.archiveFolder.findMany({ where, select: ENTITY_SELECT });
}

// Entities sitting inside a deleted folder (anywhere up the chain). They're
// in the recycle bin as far as the archive is concerned (it refuses writes
// to them), so their reminders stay dormant until the folder is restored.
async function idsInDeletedFolders(kind: EntityKind, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const start =
    kind === "item"
      ? `SELECT e."id"::text AS "entityId", f."id", f."parentFolderId", f."deletedAt"
         FROM archive."archive_items" e JOIN archive."archive_folders" f ON f."id" = e."folderId" WHERE e."id" = ANY($1::uuid[])`
      : `SELECT e."id"::text AS "entityId", f."id", f."parentFolderId", f."deletedAt"
         FROM archive."archive_folders" e JOIN archive."archive_folders" f ON f."id" = e."parentFolderId" WHERE e."id" = ANY($1::uuid[])`;
  const rows = await db.$queryRawUnsafe<{ entityId: string }[]>(
    `WITH RECURSIVE chain AS (
       ${start}
       UNION ALL
       SELECT c."entityId", p."id", p."parentFolderId", p."deletedAt"
       FROM archive."archive_folders" p JOIN chain c ON p."id" = c."parentFolderId"
     )
     SELECT DISTINCT "entityId" FROM chain WHERE "deletedAt" IS NOT NULL`,
    ids,
  );
  return new Set(rows.map((row) => row.entityId));
}

export async function getFolderOccurrenceDisplayInfo(companyId: string, tenantId: string, folderIds: string[]) {
  const map = new Map<string, { name: string }>();
  if (folderIds.length === 0) return map;
  const rows = await db.$queryRawUnsafe<{ id: string; name: string }[]>(
    `SELECT "id" AS "id", "name" AS "name" FROM archive."archive_folders"
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "id" = ANY($3::uuid[]) AND "deletedAt" IS NULL`,
    companyId,
    tenantId,
    folderIds,
  );
  const inDeleted = await idsInDeletedFolders("folder", rows.map((row) => row.id));
  for (const row of rows) if (!inDeleted.has(row.id)) map.set(row.id, { name: row.name });
  return map;
}

export async function getItemOccurrenceDisplayInfo(companyId: string, tenantId: string, itemIds: string[]) {
  const map = new Map<string, { name: string; folderId: string }>();
  if (itemIds.length === 0) return map;
  const rows = await db.$queryRawUnsafe<{ id: string; name: string; folderId: string }[]>(
    `SELECT "id" AS "id", "name" AS "name", "folderId" AS "folderId" FROM archive."archive_items"
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "id" = ANY($3::uuid[]) AND "deletedAt" IS NULL`,
    companyId,
    tenantId,
    itemIds,
  );
  const inDeleted = await idsInDeletedFolders("item", rows.map((row) => row.id));
  for (const row of rows) if (!inDeleted.has(row.id)) map.set(row.id, { name: row.name, folderId: row.folderId });
  return map;
}

// ---- reconcile + due date sync ---------------------------------------------

type ReminderRow = {
  id: string;
  companyId: string;
  tenantId: string;
  recurrenceType: RecurrenceType | null;
  recurrenceConfig: Prisma.JsonValue;
  onceDate: string | null;
  completedAt: Date | null;
};

// Missed dates of one repeating reminder that stay actionable; older ones are
// auto-resolved so a neglected reminder can't flood the dashboard.
const MAX_MISSED_PER_REMINDER = 5;

// Drops open occurrences that no longer fit the reminder (edited/completed),
// creates any missing ones in the window, and caps the missed backlog.
async function reconcileReminder(reminder: ReminderRow, entityKind: ArchiveReminderEntityKind, entityId: string, today: string) {
  const rule: ReminderRule = reminder;
  await prisma.$transaction(async (tx) => {
    const open = await tx.archiveReminderOccurrence.findMany({
      where: { reminderId: reminder.id, status: { in: ["PENDING", "SNOOZED"] } },
      select: { id: true, occurrenceDate: true },
    });
    const staleIds = open.filter((row) => !isOccurrenceStillValid(rule, row.occurrenceDate)).map((row) => row.id);
    if (staleIds.length > 0) await tx.archiveReminderOccurrence.deleteMany({ where: { id: { in: staleIds } } });

    const dates = reminderOccurrenceDates(rule, today);
    if (dates.length > 0) {
      // skipDuplicates = INSERT ... ON CONFLICT DO NOTHING on (reminderId,
      // occurrenceDate), so existing rows (any status) are left untouched.
      await tx.archiveReminderOccurrence.createMany({
        data: dates.map((occurrenceDate) => ({
          companyId: reminder.companyId,
          tenantId: reminder.tenantId,
          reminderId: reminder.id,
          entityKind,
          entityId,
          occurrenceDate,
          status: "PENDING" as const,
        })),
        skipDuplicates: true,
      });
    }

    if (reminder.recurrenceType) {
      const missed = await tx.archiveReminderOccurrence.findMany({
        where: { reminderId: reminder.id, status: "PENDING", occurrenceDate: { lt: today } },
        orderBy: { occurrenceDate: "asc" },
        select: { id: true },
      });
      if (missed.length > MAX_MISSED_PER_REMINDER) {
        const excess = missed.slice(0, missed.length - MAX_MISSED_PER_REMINDER).map((row) => row.id);
        await tx.archiveReminderOccurrence.updateMany({ where: { id: { in: excess } }, data: { status: "DONE", resolvedAt: new Date() } });
      }
    }
  });
}

// Effective dates of each reminder's open occurrences (snoozedUntil wins).
async function openOccurrenceDatesByReminder(reminderIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (reminderIds.length === 0) return map;
  const rows = await prisma.archiveReminderOccurrence.findMany({
    where: { reminderId: { in: reminderIds }, status: { in: ["PENDING", "SNOOZED"] } },
    select: { reminderId: true, occurrenceDate: true, status: true, snoozedUntil: true },
  });
  for (const row of rows) {
    const date = row.status === "SNOOZED" && row.snoozedUntil ? row.snoozedUntil : row.occurrenceDate;
    map.set(row.reminderId, [...(map.get(row.reminderId) ?? []), date]);
  }
  return map;
}

type DatesResult = Awaited<ReturnType<typeof archive.setItemDates>> | Awaited<ReturnType<typeof archive.setFolderDates>>;

// The archive package has no system mode: every dates write needs a real
// user with manage_metadata on the entity. Background writes (dueAt sync,
// the backfill) try, in order, the request's own user, the entity's creator
// and then every other active archive admin of the company, and keep the
// first one the archive accepts — the creator alone isn't enough, since
// their grant can be gone (e.g. a folder whose admin access was frozen).
async function setEntityDates(
  kind: EntityKind,
  row: ArchiveEntityRow,
  dates: { dueAt?: string | null; expiresAt?: string | null },
  ctx?: ArchiveContextInput,
): Promise<DatesResult> {
  const admins = await getActiveArchiveAdminUserIds(row.companyId);
  const actorIds = [...new Set([...(ctx ? [ctx.userId] : []), row.createdByUserId, ...admins])];
  let last: DatesResult | undefined;
  for (const userId of actorIds) {
    const actor: ArchiveContextInput = { userId, companyId: row.companyId, tenantId: row.tenantId, archiveModuleAccess: true };
    last = kind === "item" ? await archive.setItemDates(actor, row.id, dates) : await archive.setFolderDates(actor, row.id, dates);
    if (last.ok) return last;
  }
  // actorIds always holds at least the creator, so `last` is set.
  return last as DatesResult;
}

async function setEntityDueAt(kind: EntityKind, row: ArchiveEntityRow, date: string | null, ctx?: ArchiveContextInput) {
  const current = row.dueAt ? getOsloDateKey(row.dueAt) : null;
  if (current === date) return;
  const result = await setEntityDates(kind, row, { dueAt: date ? `${date}T00:00:00.000Z` : null }, ctx);
  if (!result.ok) console.error(`[archive-reminders] couldn't sync ${kind} ${row.id} due date:`, result.error.message);
}

// Reconciles every reminder of one entity, then points its dueAt at the
// earliest open one (or clears it when none is left).
export async function refreshEntityReminders(kind: EntityKind, entityId: string, ctx?: ArchiveContextInput): Promise<void> {
  const [row] = await findEntities(kind, { id: { in: [entityId] } });
  if (!row || row.deletedAt || (await idsInDeletedFolders(kind, [row.id])).has(row.id)) return;
  const today = getOsloDateKey();
  const reminders = await prisma.archiveReminder.findMany({ where: { entityKind: toDbKind(kind), entityId } });
  for (const reminder of reminders) await reconcileReminder(reminder, toDbKind(kind), entityId, today);
  const open = await openOccurrenceDatesByReminder(reminders.map((r) => r.id));
  const due = entityDueDate(reminders.map((r) => reminderNextDate(r, open.get(r.id) ?? [], today)));
  await setEntityDueAt(kind, row, due, ctx);
}

// The scheduled/lazy pass over every reminder (optionally one company).
export async function generateAndReconcileArchiveReminderOccurrences(options: { companyId?: string } = {}): Promise<void> {
  const reminders = await prisma.archiveReminder.findMany({ where: options.companyId ? { companyId: options.companyId } : {} });
  const byEntity = new Map<string, { kind: EntityKind; entityId: string }>();
  for (const r of reminders) byEntity.set(`${r.entityKind}:${r.entityId}`, { kind: r.entityKind === "ITEM" ? "item" : "folder", entityId: r.entityId });

  for (const kind of ["item", "folder"] as const) {
    const ids = [...byEntity.values()].filter((e) => e.kind === kind).map((e) => e.entityId);
    if (ids.length === 0) continue;
    const rows = await findEntities(kind, { id: { in: ids } });
    const inDeleted = await idsInDeletedFolders(kind, ids);
    const today = getOsloDateKey();
    for (const row of rows) {
      if (row.deletedAt || inDeleted.has(row.id)) continue; // kept for a restore, just not active
      const own = reminders.filter((r) => r.entityKind === toDbKind(kind) && r.entityId === row.id);
      for (const reminder of own) await reconcileReminder(reminder, toDbKind(kind), row.id, today);
      const open = await openOccurrenceDatesByReminder(own.map((r) => r.id));
      await setEntityDueAt(kind, row, entityDueDate(own.map((r) => reminderNextDate(r, open.get(r.id) ?? [], today))));
    }
  }
}

// ---- CRUD ------------------------------------------------------------------

function toView(row: ReminderRow & ReminderRecipients & { description: string }, open: string[], today: string): ArchiveReminderView {
  return {
    id: row.id,
    description: row.description,
    recurrenceType: row.recurrenceType,
    recurrenceConfig: row.recurrenceType ? row.recurrenceConfig : null,
    onceDate: row.onceDate,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    nextDate: reminderNextDate(row, open, today),
    recipientUserIds: row.recipientUserIds,
    recipientRoleIds: row.recipientRoleIds,
  };
}

export async function listEntityReminders(companyId: string, kind: EntityKind, entityId: string): Promise<ArchiveReminderView[]> {
  const rows = await prisma.archiveReminder.findMany({
    where: { companyId, entityKind: toDbKind(kind), entityId },
    orderBy: { createdAt: "asc" },
  });
  const open = await openOccurrenceDatesByReminder(rows.map((r) => r.id));
  const today = getOsloDateKey();
  return rows.map((row) => toView(row, open.get(row.id) ?? [], today));
}

export async function countEntityReminders(companyId: string, kind: EntityKind, entityId: string): Promise<number> {
  return prisma.archiveReminder.count({ where: { companyId, entityKind: toDbKind(kind), entityId } });
}

function toData(input: ReminderInput) {
  return {
    description: input.description,
    recurrenceType: input.recurrenceType,
    recurrenceConfig: input.recurrenceType ? (input.recurrenceConfig as Prisma.InputJsonValue) : Prisma.JsonNull,
    onceDate: input.onceDate,
    recipientUserIds: input.recipientUserIds,
    recipientRoleIds: input.recipientRoleIds,
  };
}

export async function createEntityReminder(ctx: ArchiveContextInput, kind: EntityKind, entityId: string, input: ReminderInput) {
  const row = await prisma.archiveReminder.create({
    data: { companyId: ctx.companyId, tenantId: ctx.tenantId, entityKind: toDbKind(kind), entityId, ...toData(input) },
  });
  await refreshEntityReminders(kind, entityId, ctx);
  return row.id;
}

async function findOwnReminder(companyId: string, reminderId: string) {
  return prisma.archiveReminder.findFirst({ where: { id: reminderId, companyId } });
}

export async function updateEntityReminder(ctx: ArchiveContextInput, reminderId: string, input: ReminderInput): Promise<boolean> {
  const existing = await findOwnReminder(ctx.companyId, reminderId);
  if (!existing) return false;
  // Editing the schedule re-arms a completed once reminder.
  const scheduleChanged = existing.onceDate !== input.onceDate || existing.recurrenceType !== input.recurrenceType;
  await prisma.archiveReminder.update({
    where: { id: reminderId },
    data: { ...toData(input), ...(scheduleChanged ? { completedAt: null } : {}) },
  });
  if (scheduleChanged && !input.recurrenceType) {
    // The old once date's (done) occurrence must not block the new one.
    await prisma.archiveReminderOccurrence.deleteMany({ where: { reminderId } });
  }
  await refreshEntityReminders(existing.entityKind === "ITEM" ? "item" : "folder", existing.entityId, ctx);
  return true;
}

export async function deleteEntityReminder(ctx: ArchiveContextInput, reminderId: string): Promise<boolean> {
  const existing = await findOwnReminder(ctx.companyId, reminderId);
  if (!existing) return false;
  await prisma.archiveReminder.delete({ where: { id: reminderId } }); // occurrences cascade
  await refreshEntityReminders(existing.entityKind === "ITEM" ? "item" : "folder", existing.entityId, ctx);
  return true;
}

// Dashboard accept/snooze of one occurrence. Accepting a once reminder's
// occurrence completes the reminder itself.
export async function resolveArchiveReminderOccurrence(
  companyId: string,
  occurrenceId: string,
  action: "accept" | "snooze",
): Promise<{ ok: true } | { ok: false; reason: "NOT_FOUND" }> {
  const existing = await prisma.archiveReminderOccurrence.findFirst({
    where: { id: occurrenceId, companyId },
    select: { id: true, reminderId: true, entityKind: true, entityId: true, reminder: { select: { recurrenceType: true } } },
  });
  if (!existing) return { ok: false, reason: "NOT_FOUND" };

  if (action === "accept") {
    await prisma.archiveReminderOccurrence.update({ where: { id: occurrenceId }, data: { status: "DONE", resolvedAt: new Date() } });
    if (!existing.reminder.recurrenceType) {
      await prisma.archiveReminder.update({ where: { id: existing.reminderId }, data: { completedAt: new Date() } });
    }
  } else {
    await prisma.archiveReminderOccurrence.update({
      where: { id: occurrenceId },
      data: { status: "SNOOZED", snoozedUntil: addDaysIso(getOsloDateKey(), SNOOZE_DAYS) },
    });
  }

  await refreshEntityReminders(existing.entityKind === "ITEM" ? "item" : "folder", existing.entityId);
  return { ok: true };
}

// ---- one-time backfill -----------------------------------------------------

export type LegacyReminderBackfillSummary = {
  apply: boolean;
  remindersCreated: number;
  expiryDatesCleared: number;
  entities: Array<{ kind: EntityKind; id: string; reminders: ReminderInput[] }>;
  // Archive writes that were refused (so a run can be checked without logs).
  failures: Array<{ kind: EntityKind; id: string; step: "clear-expiry"; category: string; message: string }>;
};

// Converts what the SQL migration couldn't: one-time due dates (+ their old
// note description) and expiry dates, which live in the archive DB, into
// once reminders, then clears expiresAt (expiry was folded into reminders).
// Idempotent: a once reminder with the same entity + date + description is
// never created twice, and cleared expiry dates aren't seen again.
export async function backfillLegacyReminders(options: { apply: boolean }): Promise<LegacyReminderBackfillSummary> {
  const summary: LegacyReminderBackfillSummary = { apply: options.apply, remindersCreated: 0, expiryDatesCleared: 0, entities: [], failures: [] };

  for (const kind of ["item", "folder"] as const) {
    const found = await findEntities(kind, { deletedAt: null, OR: [{ dueAt: { not: null } }, { expiresAt: { not: null } }] });
    // Skipped while inside a deleted folder; re-run after a restore.
    const inDeleted = await idsInDeletedFolders(kind, found.map((row) => row.id));
    const rows = found.filter((row) => !inDeleted.has(row.id));
    if (rows.length === 0) continue;
    const ids = rows.map((row) => row.id);
    const notes =
      kind === "item"
        ? (await prisma.archiveItemReminderNote.findMany({ where: { itemId: { in: ids } } })).map((n) => ({ ...n, entityId: n.itemId }))
        : (await prisma.archiveFolderReminderNote.findMany({ where: { folderId: { in: ids } } })).map((n) => ({ ...n, entityId: n.folderId }));
    const noteById = new Map(notes.map((note) => [note.entityId, note]));

    for (const row of rows) {
      const note = noteById.get(row.id);
      const candidates = legacyRemindersFor({
        dueDate: row.dueAt ? getOsloDateKey(row.dueAt) : null,
        expiresDate: row.expiresAt ? getOsloDateKey(row.expiresAt) : null,
        hasRecurringNote: Boolean(note?.recurrenceType),
        noteDescription: note?.description || null,
      });
      if (candidates.length === 0) continue;

      const existing = await prisma.archiveReminder.findMany({
        where: { entityKind: toDbKind(kind), entityId: row.id, recurrenceType: null },
        select: { onceDate: true, description: true },
      });
      const missing = candidates.filter((c) => !existing.some((e) => e.onceDate === c.onceDate && e.description === c.description));
      summary.entities.push({ kind, id: row.id, reminders: missing });
      if (!options.apply) continue;

      for (const input of missing) {
        await prisma.archiveReminder.create({
          data: { companyId: row.companyId, tenantId: row.tenantId, entityKind: toDbKind(kind), entityId: row.id, ...toData(input) },
        });
        summary.remindersCreated += 1;
      }
      if (row.expiresAt) {
        const cleared = await setEntityDates(kind, row, { expiresAt: null });
        if (cleared.ok) summary.expiryDatesCleared += 1;
        else {
          console.error(`[archive-reminders] couldn't clear ${kind} ${row.id} expiry:`, cleared.error.message);
          summary.failures.push({ kind, id: row.id, step: "clear-expiry", category: cleared.error.category, message: cleared.error.message });
        }
      }
      await refreshEntityReminders(kind, row.id);
    }
  }
  return summary;
}

// ---- recipients ------------------------------------------------------------

// The archive groups (role ids) a user is currently assigned to — for the
// dashboard's "addressed to me" filter (isReminderVisibleTo).
export async function getUserArchiveRoleIds(companyId: string, tenantId: string, userId: string): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ roleId: string }[]>(
    `SELECT "roleId" AS "roleId" FROM archive."archive_role_assignments"
     WHERE "companyId" = $1 AND "tenantId" = $2 AND "platformUserId" = $3 AND "removedAt" IS NULL`,
    companyId,
    tenantId,
    userId,
  );
  return rows.map((row) => row.roleId);
}
