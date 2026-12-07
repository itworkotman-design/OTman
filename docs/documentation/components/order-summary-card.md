# Order Summary Card

## Source

- `app/_components/Dahsboard/booking/create/OrderSummaryCard.tsx`

## Responsibility

Admin-only box rendered by `BookingCalculatorPanel` under the partner calculator (desktop sidebar and mobile drawer), so the key order details can be read without scrolling back up the order form. Takes the live form values (`OrderSummaryFields` from `BookingEditor`).

- Every summary field is always listed (`buildOrderSummaryLines`), as a checklist of the order's mandatory info:
  - green check: filled in, with a copy button that copies just that value;
  - red cross: missing (label greyed out);
  - Order ID on an unsaved order: neutral dash + "Assigned when the order is saved", since the admin can't fill it in.
- The marks are a reminder only — nothing is blocked.
- The header copy button copies the whole text (`buildOrderSummaryText`, filled lines only, line breaks kept).

## Functions

| Function | Description |
| --- | --- |
| `OrderSummaryCard` | Renders the titled checklist for the given `fields` and `locale`, with per-line and whole-summary copy buttons. |
| `CheckIcon` / `CrossIcon` | Green check / red cross status marks (labelled for screen readers). |
| `PendingIcon` | Neutral dash for the not-yet-assigned order ID. |
