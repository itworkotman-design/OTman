# lib/docArchive/reminders.ts (+ reminderSchedule.ts, reminderRoutes.ts)

## Responsibility

These files cover archive reminders: any number per folder or item (`ArchiveReminder` in `prisma/schema.prisma`, main DB). A reminder is either:

- **Once:** `recurrenceType` is null and `onceDate` is a "YYYY-MM-DD" date. `completedAt` is set when its occurrence is marked done.
- **Repeating:** `recurrenceType` + `recurrenceConfig`, with the same shapes as Scheduler Orders (see `lib/orders/recurringOrders/occurrenceDates.ts`).

Each date a reminder needs attention on is an `ArchiveReminderOccurrence` row (cascade-deleted with its reminder). The dashboard's Reminders widget lists and resolves these rows. Expiry dates were folded into reminders, so a once reminder replaces them.

## reminderSchedule.ts (pure, unit-tested)

- `validateReminderInput(body)`: checks the API payload. It trims the description (max 500 characters). A once reminder needs a valid date, and a repeating one needs a valid config.
- `reminderOccurrenceDates(rule, today)`: which occurrence dates should exist. Repeating: every match in [today − 14, today + 7]. Once: its date once it's ≤ today + 7, however long ago.
- `isOccurrenceStillValid(rule, date)`: whether an open occurrence survives an edit.
- `reminderNextDate(rule, openDates, today)`: the date the reminder next needs attention.
  - The earliest open (or snoozed-to) date wins.
  - With nothing open, a repeating reminder points at its next match after today, and a once reminder at its date until it's completed.
- `entityDueDate(nextDates)`: the earliest date, which becomes the entity's `dueAt`.
- `legacyRemindersFor(...)`: maps the old one-time `dueAt` and `expiresAt` to once reminders for the backfill.

## reminders.ts

- **Reads:** `listEntityReminders` (each row with its `nextDate`) and `countEntityReminders` (the settings tab dot).
- **Writes:** `createEntityReminder`, `updateEntityReminder` and `deleteEntityReminder`, each followed by `refreshEntityReminders`, which reconciles the entity's occurrences and syncs its `dueAt`.
  - Changing a once reminder's date re-arms it: `completedAt` is cleared and its old occurrence removed.
- **Dashboard actions:** `resolveArchiveReminderOccurrence` handles accept and snooze (7 days). Accepting a once reminder completes the reminder itself.
- **Reminder pass:** `generateAndReconcileArchiveReminderOccurrences({ companyId? })`, used by the cron, generate-now and the lazy dashboard read.
- **Display info:** `getFolderOccurrenceDisplayInfo` and `getItemOccurrenceDisplayInfo` return names for the dashboard rows.
- **Backfill:** `backfillLegacyReminders({ apply })`, the one-time migration of one-time due dates and expiry dates (see `integrations/archive-reminders-cron.md`).

## reminderRoutes.ts and the routes

All of these are archive-admin only.

- **Entity reminders:** `GET`/`POST /api/archive/{items,folders}/[id]/reminders`. The entity must be readable via `readItem`/`readFolder`.
- **One reminder:** `PATCH`/`DELETE /api/archive/reminders/[reminderId]`, scoped to the caller's company.
- **Dashboard:** `GET /api/archive/reminder-occurrences` returns the open occurrences, each with its reminder's `description` and a `repeats` flag. `PATCH /api/archive/reminder-occurrences/[occurrenceId]` handles `{ action: "accept" | "snooze" }`.

## Recipients (who sees a reminder)

- `recipientUserIds` and `recipientRoleIds` (archive group ids) on `ArchiveReminder` decide whose dashboard a reminder shows on. Both empty means every archive admin; this is the default, and migrated reminders get it.
- `isReminderVisibleTo` (in `reminderSchedule.ts`, unit-tested) applies the rule. `GET /api/archive/reminder-occurrences` filters by it, using the caller's groups from `getUserArchiveRoleIds`.
- Admins who aren't on a reminder don't see it on their dashboard, but can still see and edit it in the item's settings.
- Done and snooze are shared: whoever acts on a reminder clears it for every recipient.
- Only archive admins can be picked. On create and update, `reminderRoutes.ts` rejects (`INVALID_RECIPIENT`) any user who isn't an active archive admin of the company, and any group that isn't a user-created one.
- User-created groups come from `listUserFacingArchiveRoles` in `lib/docArchive/archiveGroups.ts`, which `GET /api/archive/roles` also uses now.

## Writes to the archive and items in deleted folders

- The archive package has no system mode, so every `dueAt`/`expiresAt` write needs a user with `manage_metadata` on the entity. `setEntityDates` tries, in order: the request's own user, the entity's creator, then every other active archive admin of the company. It keeps the first one the archive accepts; archive history shows that user.
- An entity inside a deleted folder (anywhere up the chain, see `idsInDeletedFolders`) is treated as being in the recycle bin. The archive refuses writes to it with `not_found`.
  - The reminder pass and `refreshEntityReminders` skip it, the dashboard drops its rows, and the backfill skips it.
  - Its reminders stay dormant and come back if the folder is restored. Re-run the backfill after a restore to migrate the old dates of anything restored.
- The backfill response includes `failures` (entity, step, archive error), so a run can be checked without the server logs.
