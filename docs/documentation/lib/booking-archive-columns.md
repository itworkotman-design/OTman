# Booking Archive Columns

## Source

- `lib/booking/archiveColumns.ts`

## Responsibility

Defines the column sets, export metadata, and visibility helpers used by the booking archive across each dashboard role view. The admin view labels the assigned-store column as `Store`, keeps that store column ahead of `Customer name`, uses the order `customerName` field for the admin customer column, and includes an admin-only DNB discount column. The normalized `Drivers` column is shown to admins and subcontractors (after `Customer notes` for subcontractors), not to order creators. Driver exports use canonical configured names, join multi-driver values, and map blank, zero, and dash-only values to `No driver`. Order-creator archives include the non-exported `Alerts` column, subcontractor archives show `priceSubcontractor` instead of `priceExVat`, customer price columns export the effective total from `priceExVat - rabatt + leggTil`, subcontractor price columns export the effective total from `priceSubcontractor - subcontractorMinus + subcontractorPlus`, and cancelled rows never display below the protected-fee cancelled total even when older stored base prices are already zeroed. Exported price columns return numeric values without `NOK`, visibility sanitizing migrates older saved admin layouts from `customerName` to `createdBy`, and the admin and subcontractor visibility storage keys are versioned (`:v2`) so existing browsers receive the new default driver column once (this resets previously saved layouts for those views).

## Functions

| Function | Description |
| --- | --- |
| `formatCell` | Normalizes empty export values into `-`. |
| `formatMoney` | Returns archive numeric totals as Excel-friendly numbers, or blank values when missing. |
| `getDnbDiscountArchiveAmount` | Returns the DNB portion of a stacked discount from the saved pricing snapshot or adjusted stored totals when the flag is enabled. |
| `getEffectiveArchiveCustomerTotal` | Calculates the customer-facing archive total from stored price, discount, and add-on fields, with cancelled rows clamped to at least the protected fee total. Homepage orders (`WHITE_GOODS`) store ex. VAT like every other order, so the stored total is shown as is. |
| `getEffectiveArchiveSubcontractorTotal` | Calculates the subcontractor archive total from stored subcontractor price, minus, and plus fields, with cancelled rows clamped to at least the protected fee total. |
| `getBookingArchiveColumns` | Returns the configured column list for a given archive view mode. |
| `getDefaultVisibleBookingArchiveColumns` | Returns the default visible-column order for a given view mode. |
| `getWebsiteOrdersColumns` | Returns the column definitions offered on the dashboard Website orders page: the admin columns minus store/cashier/DNB. Keeps `orderNumber`, which holds the public order number the customer was given. |
| `getWebsiteOrdersVisibleColumns` | Returns the ids of `getWebsiteOrdersColumns()`, which are the default visible set on the Website orders page. |
| `sanitizeWebsiteOrdersVisibleColumns` | Applies the admin sanitizing to a saved Website orders layout, then narrows it to the website set. Falls back to the defaults when nothing usable is left. |
| `getWebsiteOrdersVisibilityStorageKey` | localStorage key for the Website orders column layout, separate from the main admin archive's key. |
| `sanitizeVisibleBookingArchiveColumns` | Filters persisted column ids down to the valid ids for the current view mode and migrates older admin `customerName` visibility to `createdBy`. |
| `getBookingArchiveExportColumns` | Returns the currently visible columns that are exportable. |
| `getBookingArchiveVisibilityStorageKey` | Builds the local-storage key used to persist archive column visibility. |
| `groupBookingArchiveColumns` | Splits a column list into the "Hide columns" modal categories (Order, Date & time, Customer, Addresses, Store, Partner & driver, Price, History), in that fixed order, dropping empty categories. `COLUMN_CATEGORY` is a `Record` over every column id, so a new column fails typecheck until it gets a category. |

## Notes

- `SUBCONTRACTOR` and `ORDER_CREATOR` now include the `displayId` column so non-admin users can see the same order id admins already had.
- The admin `mail` column id is still used internally for saved column visibility and exports, but its user-facing label is now `Alerts` because the cell combines email attention and non-email order notifications.
- Admin and subcontractor views now use a single `orderSummary` column instead of separate `productsSummary`, `deliveryTypeSummary`, and `servicesSummary` columns. The export value comes from the shared compact summary text.
- Subcontractor exports use the subcontractor price column and do not include the full customer total by default.
- Order-creator exports skip the `Alerts` column because it has no export header or export value.
- Price exports are numeric and omit `NOK` so Excel formulas and sums work.
- Saved column visibility now migrates the removed legacy summary ids to `orderSummary`, keeps `orderSummary` always visible for admin and subcontractor archive views, and automatically restores `priceExVat` when `priceSubcontractor` is still visible.
- Column labels and export headers are now English.
- `deliveryDate` exports now use `dd/mm/yyyy`, while `createdAt` and `updatedAt` exports use `dd/mm/yyyy HH:mm`.
