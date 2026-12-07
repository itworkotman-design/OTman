# Order Summary Text

## Source

- `lib/booking/orderSummaryText.ts`

## Responsibility

Builds the admin order summary shown under the partner calculator (`OrderSummaryCard`). Fixed field order: order ID (`displayId`, only once the order is saved), order number, delivery date (`dd.mm.yyyy`), time window, delivery address, customer phone, customer email, description (own line breaks kept, Windows `\r\n` normalized to `\n`). Labels follow the booking UI locale.

## Functions

| Function | Description |
| --- | --- |
| `buildOrderSummaryLines` | Returns every field as `{ key, label, value, autoAssigned }`, empty ones included (`value: ""`). `autoAssigned` is true only for the order ID, which the system sets on save. |
| `buildOrderSummaryText` | Returns the copyable text: one `Label: value` line per filled-in field (description last, inline), or `""` when nothing is filled in. |
