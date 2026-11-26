-- Multiple reminders per archive folder/item (ArchiveReminder), replacing the
-- one-per-entity ArchiveFolderReminderNote/ArchiveItemReminderNote.
--
-- Data: every RECURRING note becomes a reminder here (keeping the note's id),
-- and its open occurrences are re-pointed at it. One-time reminders and
-- expiry dates can't be moved by SQL (their date is the archive DB's
-- dueAt/expiresAt) — run the archive-backfill-reminders cron route for those.
-- The old note tables stay until that backfill has run.

-- CreateTable
CREATE TABLE "ArchiveReminder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityKind" "ArchiveReminderEntityKind" NOT NULL,
    "entityId" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "recurrenceType" "RecurrenceType",
    "recurrenceConfig" JSONB,
    "onceDate" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArchiveReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArchiveReminder_companyId_tenantId_idx" ON "ArchiveReminder"("companyId", "tenantId");

-- CreateIndex
CREATE INDEX "ArchiveReminder_entityKind_entityId_idx" ON "ArchiveReminder"("entityKind", "entityId");

-- Copy recurring notes
INSERT INTO "ArchiveReminder" ("id", "companyId", "tenantId", "entityKind", "entityId", "description", "recurrenceType", "recurrenceConfig", "updatedAt")
SELECT "id", "companyId", "tenantId", 'FOLDER', "folderId", "description", "recurrenceType", "recurrenceConfig", CURRENT_TIMESTAMP
FROM "ArchiveFolderReminderNote"
WHERE "recurrenceType" IS NOT NULL;

INSERT INTO "ArchiveReminder" ("id", "companyId", "tenantId", "entityKind", "entityId", "description", "recurrenceType", "recurrenceConfig", "updatedAt")
SELECT "id", "companyId", "tenantId", 'ITEM', "itemId", "description", "recurrenceType", "recurrenceConfig", CURRENT_TIMESTAMP
FROM "ArchiveItemReminderNote"
WHERE "recurrenceType" IS NOT NULL;

-- DropIndex
DROP INDEX "ArchiveReminderOccurrence_entityKind_entityId_occurrenceDat_key";

-- AlterTable (nullable first so existing rows can be re-pointed)
ALTER TABLE "ArchiveReminderOccurrence" ADD COLUMN "reminderId" TEXT;

UPDATE "ArchiveReminderOccurrence" o
SET "reminderId" = r."id"
FROM "ArchiveReminder" r
WHERE r."entityKind" = o."entityKind" AND r."entityId" = o."entityId";

-- Occurrences of a recurrence that was since cleared have no reminder left.
DELETE FROM "ArchiveReminderOccurrence" WHERE "reminderId" IS NULL;

ALTER TABLE "ArchiveReminderOccurrence" ALTER COLUMN "reminderId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveReminderOccurrence_reminderId_occurrenceDate_key" ON "ArchiveReminderOccurrence"("reminderId", "occurrenceDate");

-- AddForeignKey
ALTER TABLE "ArchiveReminderOccurrence" ADD CONSTRAINT "ArchiveReminderOccurrence_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "ArchiveReminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
