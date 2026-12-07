# Dashboard Conversations Route

## Source

- `app/api/dashboard/conversations/route.ts`

## Responsibility

Feeds the Dashboard Home "Conversations" card: the active company's orders whose email conversation is waiting on the company — `needsEmailAttention` or `unreadInboundEmailCount > 0`, the same flags that light up the booking archive's alert column (a customer/store wrote in, or an outbound send failed). Read-only; replying happens in the order's Alert Center. Gated by `requireDashboardSection(session, "CONVERSATIONS")`: Dashboard app, the Conversations switch, the Booking app and an `OWNER`/`ADMIN` role (order creators have their own "unread admin reply" state, see `orders-route.md`).

## Functions

| Function | Description |
| --- | --- |
| `GET` | 401 without a session, 409 without an active company, 403 unless the Conversations section is visible to this person. Returns up to 50 orders, newest inbound email first, each with order details (`displayId`, `orderNumber`, `customer`, `store`, `deliveryDate`, `status`, `isWebsiteOrder`, `unreadCount`) and its latest message (`direction`, `failed`, `from`, `subject` without the thread token, `preview` from `buildConversationPreview`, `at`), or `lastMessage: null` when none is stored. |
