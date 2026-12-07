# Build Order Items From Cards

## Source

- `lib/orders/buildOrderItemsFromCards.ts`

## Responsibility

Converts saved product cards into persisted order item rows, including option metadata, visible custom-section selections, read-only WordPress mismatch rows with saved quantities, and the customer/subcontractor prices used for the order.

## Functions

| Function | Description |
| --- | --- |
| `decimalStringToCents` | Converts a decimal kroner string into integer cents. |
| `getEffectiveCustomerPrice` | Returns the discounted effective customer price when present, otherwise the base customer price. |
| `getAmount` | Resolves the effective product quantity for an order item. |
| `getPeopleCount` | Resolves the effective people count for products that support it. |
| `getHoursInput` | Resolves the effective labor-hour quantity for products that support it. |
| `findBaseProductOption` | Finds the default active option for products without explicit install, return, or extra selections. |
| `findDemontOption` | Finds the active `DEMONT` option for products that support demont. |
| `findXtraSpecialOption` | Finds the active XTRA special option. |
| `buildOrderItemsFromCards` | Builds product-card, option, visible custom-section, demont, return, and read-only WordPress mismatch item rows using effective customer prices for discounts, preserving read-only WP quantity and unit-price metadata. A return can be a global special option (dashboard) or the product's own return option (website catalog), the same lookup as the pricing engine. With `zeroBaseDeliveryPricesOver100Km` the delivery line is kept at 0 kr (`shouldZeroBaseDeliveryPrice`, shared with the engine), so the lines add up to the total. |

## Notes

- A card whose delivery is charged at the extra-unit rate stores its delivery line under the `XTRA` code, or under the XTRA special option's id and code when the catalog has one. The calculator always keys that line `code:XTRA`, so `applyNulledLineKeys` matches stored lines with `computeOrderItemLineKey` (`lib/booking/pricing/lineKey.ts`): a "Set to 0" on it zeroes the stored line either way, and the stored lines add up to the order total.
- Custom-section lines are tagged `rawData.source: "custom_section"`. The calculator keys them by code (option code or section title), not by option id, and `computeOrderItemLineKey` does the same for the stored line.
