# `app/_components/Dahsboard/home/ConversationsSection.tsx`

## Purpose

Dashboard Home card directly under Reminders: orders with pending email messages (`GET /api/dashboard/conversations`). Each row shows the order id/number, status, a Website badge for homepage orders, unread count or "Failed to send", delivery date, customer/store, and the latest message (sender, subject, time, two-line preview). No replying here — the whole row links to the order's Alert Center on the Conversation tab via `buildConversationHref` (website-orders page for homepage orders when the person has the `WEBSITE_ORDERS` module, otherwise the booking archive).

Behind the per-person Conversations dashboard switch (`canViewDashboardSection(currentUser, "CONVERSATIONS")`): Dashboard app, the switch not turned off, the Booking app enabled, and an `OWNER`/`ADMIN` role. The switch is set in Users → Edit user → Dashboard → Visible sections, and only offered there when Booking is enabled. Reloads when the tab regains focus/visibility, so answered conversations drop off after coming back.

## Functions

| Function | Description |
| --- | --- |
| `ConversationsSection` | Gates on role/module, loads the list, renders loading/empty/error states and the rows. |
| `ConversationRowLink` | One linked row. |
