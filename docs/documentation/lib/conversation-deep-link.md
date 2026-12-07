# Conversation Deep Link

## Source

- `lib/orders/conversationDeepLink.ts`

## Responsibility

The `?conversation=<orderId>` link from the Dashboard Conversations card into an order's Alert Center (Conversation tab). Read on the target page by `useConversationDeepLink`.

## Functions

| Function | Description |
| --- | --- |
| `buildConversationHref` | `/dashboard/website-orders?conversation=<id>` for homepage orders (when the caller may open that page), otherwise `/dashboard/booking?conversation=<id>`. |
| `getConversationOrderId` | Reads the order id from a query string, or `null`. |
| `withoutConversationParam` | The path-relative URL minus the `conversation` param (other params and the hash kept), so reloads don't reopen the modal. |
