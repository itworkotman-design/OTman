# app/_components/Dahsboard/archive/ReminderSettingsPanel.tsx (+ ReminderRecurrencePicker.tsx, reminderSummary.ts)

## Responsibility

This is the Reminders tab of the item and folder settings pages. It shows any number of reminders as a card list.

- **Each row:**
  - an icon: a bell for once, repeat arrows for repeating
  - the description
  - a schedule summary ("Every Monday and Thursday", "Once on 15 Jan 2027")
  - a status: Next / Today / "Overdue since …" in red / Done
  - edit and delete buttons
- **Editing:** "+ Add reminder" and the edit button open `ReminderEditor` inline. It has a description field, the schedule picker, a "First reminder: …" preview for repeating schedules, a "Show to" picker, and Cancel / Save.
- **Show to (`RecipientPicker`):** a switch between "All archive admins" and "Selected people". "Selected people" shows the chosen admins and groups as chips (with avatars) plus a "+ Add person or group" button that opens `RecipientMenu`, a custom popover with search, Admins / Groups lists and check marks. You can pick several before closing it. Saving with "Selected people" and nobody chosen is refused. The admins come from `/api/archive/coworkers` (only `archiveLevel` ADMIN, plus the current user as "you"); the groups come from `/api/archive/roles`. Each row shows a "For: …" line.
- **Loading:** the panel loads its own data from `GET {items|folders}/[id]/reminders`. After each change it calls `onChanged(count)`, so the settings page can update the tab's dot without reloading.

## ReminderRecurrencePicker

Schedule controls only:

- a segmented Once / Weekly / Monthly / Custom dates switch
- the shared OTman `DatePicker` (`app/_components/utils/DatePicker.tsx`) for Once, with past dates blocked
- weekday chips for Weekly
- day-of-month inputs for Monthly (up to 6 days)
- a month/year calendar for Custom dates

## reminderSummary.ts (pure, unit-tested)

- `describeReminderSchedule(reminder, locale)` builds the schedule text.
- `formatReminderDate(iso, locale)` formats a "YYYY-MM-DD" date by hand, so there's no timezone shift or ICU difference.
