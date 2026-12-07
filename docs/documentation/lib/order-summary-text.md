# Order Summary Text

## Source

- `lib/booking/orderSummaryText.ts`

## Responsibility

Builds the plain-text order summary shown to admins under the partner calculator (`OrderSummaryCard`) and copied by its copy button. One `Label: value` line per filled-in field, in a fixed order — order ID (`displayId`, only once the order is saved), order number, delivery date (`dd.mm.yyyy`), time window, delivery address, customer phone, customer email — followed by `Description: <description>` inline, with the description's own line breaks kept (Windows `\r\n` normalized to `\n`). Empty fields are left out; labels follow the booking UI locale.

## Functions

| Function | Description |
| --- | --- |
| `buildOrderSummaryText` | Returns the summary text for the given order fields and locale, or `""` when nothing is filled in. |
