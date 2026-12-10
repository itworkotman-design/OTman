# DatePicker (`@otman/ui`)

The single-date picker shared by all Otman apps. It lives in the `otman-ui` repo (github.com/itworkotman-design/otman-ui) and is installed at a pinned tag (see `package.json`). Change it there, not here: bump and tag a new version, then `npm install` that tag in each app.

- Props: `id` (put on the trigger button, so scroll/focus-to-field works), `value`/`onChange` (`"YYYY-MM-DD"` or `""`), optional `min`/`max`, `disabledWeekdays` (`Date.getDay()` numbers, 0 = Sunday), `locale` (`en`/`nb`), `placeholder`, `clearable`, `openMonth`, `wide` (fill the column), `className` (extra classes for the trigger; OTman passes `customInput`).
- The popover is fixed to the window (a scroll box doesn't clip it) and opens upwards when there's no room below. "Today" shows only when today may be picked.
- Used for the order delivery date in `OrderFieldsForm` (Sundays disabled for order creators) and Once in `ReminderRecurrencePicker`.
