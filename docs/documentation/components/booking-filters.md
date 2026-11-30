# `app/_components/Dahsboard/booking/archive/BookingFilters.tsx`

## Purpose
Renders the archive filter panel used on the booking archive pages.

## Functions
### `parseIsoDate(value)`
Parses a `YYYY-MM-DD` string into a local `Date` and rejects invalid dates.

### `toIsoDate(date)`
Formats a `Date` into a `YYYY-MM-DD` string for filter state and calendar keys.

### `startOfMonth(date)`
Returns the first day of the month for the provided date.

### `addMonths(date, count)`
Moves the visible calendar month backward or forward by a number of months.

### `buildCalendarDays(month)`
Builds the 6-week day grid shown in the custom date-range picker.

### `formatDisplayDate(value)`
Formats an ISO date into the user-facing date text shown in the filter panel.

### `formatRangeLabel(fromDate, toDate)`
Builds the button label for the selected date range.

### `getMonthLabel(month)`
Formats the visible calendar month header.

### `isIsoWithinRange(value, fromDate, toDate)`
Checks whether a calendar day falls inside the active date range.

### `isRangeBoundary(value, fromDate, toDate)`
Checks whether a calendar day is the start or end of the active date range.

### `BookingFilters(props)`
Owns the archive filter state, renders the status/store/subcontractor/driver/date/search controls (the driver filter is multi-pick: a select adds one driver at a time and each pick shows as a removable chip; orders must have every picked driver, and "No driver" replaces any picks), optionally renders a selected-table download button, keeps status option values aligned with the canonical lowercase order-status keys, auto-applies filter changes with a short debounce, raises quick and custom date ranges to the 1000-row show-all page size, shows the loaded row count as placeholder text for those show-all date ranges instead of displaying `1000` in the orders-per-page input, clears active date filters when a page-size shortcut button is clicked, keeps the requested orders-per-page value stable while results load, syncs the latest parent `onApply` callback into a ref through an effect so parent rerenders do not trigger repeated fetch loops, skips duplicate apply calls on first render and reset, and resets the selected filter values without needing an explicit Apply button. `statusOptions` overrides the status list: by default it is the B2B statuses, and the Website orders page also passes `approved`/`rejected`.

### `Field(props)`
Shared small wrapper for a filter label and its input content.
