# Archive Reminders Cron

## Source

- `app/api/cron/archive-reminders/route.ts`
- `app/api/cron/archive-reminder-occurrences/route.ts`
- `app/api/archive/reminders/generate-now/route.ts`
- `app/api/cron/archive-backfill-reminders/route.ts` (one-time)
- `lib/docArchive/reminders.ts`, `lib/docArchive/reminderSchedule.ts`

## Responsibility

Folders and items can have any number of reminders (`ArchiveReminder`, see [archive-reminders.md](../lib/archive-reminders.md)). There is no in-process scheduler, so the reminder pass runs whenever one of these is called:

- `POST /api/cron/archive-reminders` and `POST /api/cron/archive-reminder-occurrences` are `CRON_SECRET` bearer-authenticated. Both run the same pass, `generateAndReconcileArchiveReminderOccurrences()`. The two URLs are kept so existing schedules keep working.
- `POST /api/archive/reminders/generate-now` is session-authenticated (archive admin) and scoped to the caller's company.
- `GET /api/archive/reminder-occurrences` (the dashboard widget) runs the pass lazily for the caller's company on every read, so reminders work in dev without a cron.

The pass does the following for every reminder of every non-deleted folder or item:

- **Occurrences:** creates the missing occurrence rows (repeating: every match from 14 days back to 7 days ahead; once: its date as soon as it's within 7 days) and drops open ones that no longer fit after an edit. Of a repeating reminder's missed dates, only the latest 5 stay pending.
- **Due date:** sets the entity's own `dueAt` (the archive package's Overdue/Due soon badges and search filters) to the earliest open reminder date, or clears it.
  - Entities inside a deleted folder are skipped (see [archive-reminders.md](../lib/archive-reminders.md)).
  - It calls `archive.setFolderDates`/`setItemDates` as the creator, or failing that as another active archive admin (`setEntityDates`).
  - It only writes when the date actually changes.

Running the pass twice is a no-op the second time.

## One-time backfill (multiple reminders migration)

Migration `20261126120000_archive_multiple_reminders` moved every recurring reminder note into `ArchiveReminder` and re-pointed its occurrences.

The SQL can't move one-time reminders or expiry dates, because their dates live in the archive DB's `dueAt`/`expiresAt`. Run this right after deploying:

```
POST /api/cron/archive-backfill-reminders          # dry run, lists what it would create
POST /api/cron/archive-backfill-reminders?apply=1  # writes
```

What the backfill does:

- **Creates once reminders:** one for each one-time due date (with the old note's description) and one for each expiry date (description "Utløper").
- **Clears `expiresAt`:** expiry is now part of reminders.
- **Idempotent:** it never creates the same entity + date + description twice.

`ArchiveFolderReminderNote` and `ArchiveItemReminderNote` can be dropped once this has run on every database.

## Render deployment (manual step)

Set up a Render Cron Job that calls `POST /api/cron/archive-reminders` with the `CRON_SECRET` bearer token, e.g. once daily. As of this writing it isn't wired up in Render.
