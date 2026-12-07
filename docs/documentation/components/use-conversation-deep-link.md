# `app/_components/Dahsboard/booking/orders/useConversationDeepLink.ts`

## Purpose

Opens the order named by `?conversation=<orderId>` (from the Dashboard Conversations card) once the page knows the user may open the Alert Center, then strips the param with `history.replaceState`. Reads `window.location` instead of `useSearchParams`, so the pages need no Suspense boundary.

## Functions

| Function | Description |
| --- | --- |
| `useConversationDeepLink(enabled, onOpen)` | When `enabled`, fetches that single row via `GET /api/orders?orderId=…` (same scoping as the archive list) and calls `onOpen(row)`. Runs at most once per mount. Used by `BookingOrdersView` (admins) and the website-orders page, which open `OrderEmailModal` with `initialTab="conversation"`. |
