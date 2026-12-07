# `app/_components/Dahsboard/booking/orders/BookingOrdersView.tsx`

## Purpose
The booking order list shared by Main orders (`app/(User)/dashboard/booking/page.tsx`) and Insurance cases (`app/(User)/dashboard/booking/insurance-cases/page.tsx`). Coordinates order loading, filter state, selection state, and the archive modals.

## Functions
### `BookingOrdersView({ insuranceCases? })`
Loads archive rows and filter options, including the drivers found on the company's orders from `/api/orders/drivers` only for the admin view (loaded once admin access is known, since the current user loads asynchronously), applies the current user's saved language to booking UI labels, and sends the driver filter to `/api/orders` only for admins. It passes store options including primary and warehouse email addresses into the selection action bar and remounts that action bar when the applied store changes so its local form state resets without an effect. It coordinates the archive table, modal state, bulk actions, and selected-row exports, aborts superseded archive requests so slow initial loads cannot overwrite newer filter results, refreshes driver options after admin order edits and manual archive refreshes, passes the rendered order count to the filter panel for show-all date-range placeholder text, uses one shared selection capability for admin, subcontractor, and order-creator checkbox selection, enables selected-row exports without exposing admin bulk actions to read-only roles, and keeps the archive wrapper on full available width.

### `loadDriverOptions()`
Loads the driver choices (drivers found on the company's orders) used by the admin filter and skips the request for non-admin views. Re-runs whenever the view mode changes, so it fires once the current user resolves to an admin.

When `insuranceCases` (`{ storeMembershipId, storeLabel }`) is passed, the list is locked to that store: the access object gets `canFilterCreatedBy: false` + `lockedCreatedById` (so `BookingFilters` hides the Store filter and keeps `createdById` pinned, including on reset), the default/reset filters carry that `createdById`, the title becomes "Insurance cases" with the store name underneath, the `BulkUpdateBar` is not rendered, and `SelectionActionBar` is rendered with `showStoreEmail={false}` and `showSendGsm={false}` (only Copy selected / Export Excel / Hide columns remain).

## SMS

Owns `smsModalOpen` and renders `SendSelectedSmsModal` for the selected order ids, opened from the selection bar's "Send SMS". Not offered on the Insurance cases page. Templates are managed on the Settings page.

For admins, a row click opens `OrderEmailModal` on its "Edit order" tab (`initialTab="edit"`, with `edit` callbacks that reload orders and driver options), and the alert button opens it on the usual default tab. `OrderModal` is only used when the order is not in the loaded rows (the single-order copy flow). Non-admins keep `ReadOnlyOrderModal` and the contact modal.

`?conversation=<orderId>` (from the Dashboard Conversations card) opens that order's `OrderEmailModal` on the Conversation tab for admins, via `useConversationDeepLink`.

Before sending selected orders to GSM it asks for confirmation when any homepage order isn't confirmed and paid (`gsmNotReadyWarning`, `lib/orders/manualPayments.ts`); staff can still send them.
