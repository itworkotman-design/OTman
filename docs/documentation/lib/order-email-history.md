# Order Email History

## Source

- `lib/orders/orderEmailHistory.ts`

## Responsibility

Puts the order's email conversation (Alert Center) into the order history as "action" events (`createOrderActionEvent`), like SMS. Titles: "Email received", "Message received" (store), "Email sent", "Email sent from Gmail", "Email failed to send", "Conversation marked complete". Details hold from/to, the subject without the `[OTMAN:…]` token, a preview (`buildConversationPreview`, 500 chars, quoted thread removed), the failure reason, or how many unread messages were cleared.

## Functions

| Function | Description |
| --- | --- |
| `buildOrderEmailHistoryEntry` | Builds `{ title, actor, details }` for one event. Received emails use the sender as a `SYSTEM` actor so the history shows who wrote. |
| `logOrderEmailHistory` | Writes the entry. Never throws: a failed history write is logged instead of failing the email (or making the inbound webhook retry). |

Called from `app/api/orders/[orderId]/emails/route.ts`, `app/api/orders/[orderId]/contact/route.ts`, `app/api/integrations/email/inbound/route.ts` and `lib/email/gmailSync.ts`.
