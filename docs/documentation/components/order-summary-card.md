# Order Summary Card

## Source

- `app/_components/Dahsboard/booking/create/OrderSummaryCard.tsx`

## Responsibility

Admin-only box rendered by `BookingCalculatorPanel` under the partner calculator (desktop sidebar and mobile drawer), so the key order details can be read without scrolling back up the order form. Shows the text from `buildOrderSummaryText` (live form values from `BookingEditor`) with line breaks preserved, plus a `CopyButton` that copies the whole text. Always rendered (on a new, still-empty order too, so it shows while creating as well as editing) — with a placeholder hint until there is text; the copy button only appears once there is something to copy.

## Functions

| Function | Description |
| --- | --- |
| `OrderSummaryCard` | Renders the titled summary box and its copy button for the given `text` and `locale`. |
