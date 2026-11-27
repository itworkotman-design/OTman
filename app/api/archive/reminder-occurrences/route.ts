import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import {
  generateAndReconcileArchiveReminderOccurrences,
  getFolderOccurrenceDisplayInfo,
  getItemOccurrenceDisplayInfo,
  getUserArchiveRoleIds,
} from "@/lib/docArchive/reminders";
import { isReminderVisibleTo, UPCOMING_WINDOW_DAYS } from "@/lib/docArchive/reminderSchedule";
import { getFolderCodes, getItemCodes } from "@/lib/docArchive/folderCodes";
import { addDaysIso, getOsloDateKey } from "@/lib/dates/isoDate";

// The dashboard Reminders widget's data source — every open occurrence of
// every reminder (once and repeating) that's due, overdue, resurfaced from a
// snooze, or coming up within UPCOMING_WINDOW_DAYS. Generation runs lazily on
// every read (self-healing) so this works without the cron wired up, e.g. in
// dev. Each admin only sees reminders addressed to them (or unaddressed
// ones); done/snooze is shared by all recipients.
export async function GET(req: Request) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const companyId = result.membership.companyId;
  const tenantId = companyId;

  await generateAndReconcileArchiveReminderOccurrences({ companyId });

  const today = getOsloDateKey();
  const upcomingCutoff = addDaysIso(today, UPCOMING_WINDOW_DAYS);

  const allRows = await prisma.archiveReminderOccurrence.findMany({
    where: {
      companyId,
      OR: [
        { status: "PENDING", occurrenceDate: { lte: upcomingCutoff } },
        // Snoozed rows stay hidden until the day they were snoozed to.
        { status: "SNOOZED", snoozedUntil: { lte: today } },
      ],
    },
    include: { reminder: { select: { description: true, recurrenceType: true, recipientUserIds: true, recipientRoleIds: true } } },
  });

  // Only reminders addressed to the caller (directly or via one of their
  // archive groups); unaddressed ones go to every archive admin.
  const userRoleIds = await getUserArchiveRoleIds(companyId, tenantId, result.session.userId);
  const rows = allRows.filter((row) => isReminderVisibleTo(row.reminder, result.session.userId, userRoleIds));

  const folderIds = [...new Set(rows.filter((row) => row.entityKind === "FOLDER").map((row) => row.entityId))];
  const itemIds = [...new Set(rows.filter((row) => row.entityKind === "ITEM").map((row) => row.entityId))];

  const [folderDisplay, itemDisplay] = await Promise.all([
    getFolderOccurrenceDisplayInfo(companyId, tenantId, folderIds),
    getItemOccurrenceDisplayInfo(companyId, tenantId, itemIds),
  ]);
  const [folderCodes, itemCodes] = await Promise.all([
    getFolderCodes(companyId, tenantId, [...folderDisplay.keys()]),
    getItemCodes(
      companyId,
      tenantId,
      [...itemDisplay.entries()].map(([id, info]) => ({ id, folderId: info.folderId })),
    ),
  ]);

  const occurrences = rows
    .map((row) => {
      // A snoozed row displays/sorts by the date it was snoozed TO.
      const date = row.status === "SNOOZED" && row.snoozedUntil ? row.snoozedUntil : row.occurrenceDate;
      const isFolder = row.entityKind === "FOLDER";
      const display = isFolder ? folderDisplay.get(row.entityId) : itemDisplay.get(row.entityId);
      if (!display) return null; // entity missing/soft-deleted — drop silently
      return {
        id: row.id,
        reminderId: row.reminderId,
        entityKind: isFolder ? ("folder" as const) : ("item" as const),
        entityId: row.entityId,
        code: (isFolder ? folderCodes.get(row.entityId) : itemCodes.get(row.entityId)) ?? "?",
        name: display.name,
        description: row.reminder.description || null,
        repeats: row.reminder.recurrenceType !== null,
        date: `${date}T00:00:00.000Z`,
        status: row.status,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  return NextResponse.json({ ok: true, occurrences });
}
