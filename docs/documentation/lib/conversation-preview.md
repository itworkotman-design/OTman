# Conversation Preview

## Source

- `lib/orders/conversationPreview.ts`

## Responsibility

Turns an order email into a short one-line preview for the Dashboard Conversations card.

## Functions

| Function | Description |
| --- | --- |
| `buildConversationPreview` | Uses `bodyText` (or the HTML body as plain text), removes `[OTMAN:…]` thread tokens, cuts the quoted earlier conversation (`On … wrote:`, `Den … skrev …:`, `-----Original Message-----`, `>` lines; a message that is only a quote keeps its text), collapses whitespace and truncates to 240 characters with `…`. |
