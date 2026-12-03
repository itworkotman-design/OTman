# Plan: "Select all matching orders" in the booking archive (not built)

Status: **idea, not implemented** (written 2026-12-03). Build this if the archive
grows to the point where loading a whole month on one page gets slow again.

## Problem

Bulk actions (e.g. marking last month's orders `fakturert`) only act on the
orders **loaded on screen**:

- `selectedOrderIds` in `app/_components/Dahsboard/booking/orders/BookingOrdersView.tsx`
  only ever holds ids from the current page.
- `PATCH /api/orders/bulk` (`app/api/orders/bulk/route.ts`) takes an explicit
  `orderIds` list.

So the only way to act on a whole month is to set "rows per page" high enough
that the month fits on one page (the server allows up to 10,000). That makes
every load and auto-refresh of that page pull the full row data for every order.
On 2026-12-03 a ~1,700-row page caused 3–13 s queries and slowed the whole app.
The `OrderEvent` part of that was fixed separately (see `docs/documentation/api/orders-route.md`).

## Idea (Gmail-style)

Keep normal page sizes (e.g. 100). When the user ticks the header checkbox and
there are more matching orders than on the page, show a banner above the table:

> All 100 orders on this page are selected. **Select all 1,034 orders matching this filter**

Clicking it switches the selection from "these ids" to "everything matching the
current filters". Bulk actions then send the **filters**, not the ids, and the
server works out the ids itself.

## Pieces

1. **Total count in the list response.** `GET /api/orders` returns only
   `orders`, `page` and `rowsPerPage` today. Add `total`: the length of
   `matchedOrders` after search and driver filtering, which the route already
   computes before slicing the page, so it costs nothing extra.

2. **One shared filter resolver.** Move the filter → ids logic out of
   `GET /api/orders`: the `where` building (role scoping, status, store,
   subcontractor, price list, pickup address, date range, website flag), the
   search prefilter plus in-memory `orderMatchesSearch`, and the driver filter.
   Put it in e.g. `lib/orders/archiveSelection.ts` as
   `resolveArchiveOrderIds(session, membership, filters)`, and have both the
   list route and the bulk route use it so they can never disagree about what
   "matching" means.

3. **Bulk route accepts a filter selection.** `PATCH /api/orders/bulk` body
   becomes either:
   - `{ orderIds: [...], status, ... }` (today, unchanged), or
   - `{ selection: { mode: "filter", filters, expectedCount }, status, ... }`.

   For the filter form the server re-resolves the ids. If the count is not
   `expectedCount` (an order was added or changed status in the meantime), it
   refuses with `409 SELECTION_CHANGED` so the user sees the new number and
   confirms again. The per-order logic after that (held orders, paid/invoiced
   stamps, status events, partner checks, refunds) stays as it is and just
   receives the resolved ids.

4. **Confirm dialog.** Before a filter-mode bulk action, show the count and the
   price total, e.g. "Mark 1,034 orders as fakturert, total NOK 1,234,567 ex. VAT?"

5. **Selected price total.** The "N selected – NOK …" caption sums the loaded
   rows today (`getSelectedArchiveOrdersPriceTotal` in `lib/booking/archiveColumns.ts`).
   In filter mode the rows aren't loaded, so the server must compute it. Use the
   **same** `getEffectiveArchiveCustomerTotal` / `getEffectiveArchiveSubcontractorTotal`
   functions, which need `priceExVat`, `priceSubcontractor`, `pricingSnapshot`,
   `rabatt`, `leggTil`, `subcontractorMinus`/`Plus`, status and the item price
   lines, so the number matches the table exactly. Return it from the resolver
   or a small `GET /api/orders/selection-summary`.

6. **Other bulk actions** (download selected, send selected email, send to GSM,
   prepare email) can stay id-only at first. Hide or disable them in filter mode
   until each one is converted.

## Safety

- Admin/owner only, the same as the bulk route today.
- Keep a hard upper limit for filter mode (e.g. 5,000 orders) and say so in the UI.
- Write in batches inside transactions so a failure halfway doesn't leave a
  month half-updated without the user knowing; report how many were updated.
- Tests first: resolver parity with `GET /api/orders` for every filter, the
  `expectedCount` mismatch path, and the role scoping (a subcontractor or order
  creator must never resolve another store's orders).
