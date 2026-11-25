# From Product Cards

## Source

- `lib/booking/pricing/fromProductCards.ts`

## Responsibility

Builds calculator-ready product breakdowns from saved product cards, including shared XTRA delivery pricing where install-only can hold the main delivery price, install-only delivery-type pricing, visible custom-section pricing, the return-only rule that applies `RETURNIN` transport once per order to a deterministic primary return product, the guard that prevents return-only products from receiving `RETURNIN` or `XTRA` when indoor transport is already covered, the over-100-km rule that zeroes non-XTRA base delivery lines, imported install selections that must stay active even when no delivery type is selected on the card, and read-only WordPress price snapshots that preserve saved unit prices and quantities exactly.

## Functions

| Function | Description |
| --- | --- |
| `findAutomaticXtraSpecialOption` | Finds the active XTRA special option used for additional quantity pricing. |
| `shouldUseXtraDeliveryPricing` | Checks whether a card should use the shared XTRA delivery rate instead of the base rate. |
| `isTransportDeliveryType` | Detects delivery types that cover order transport through full or XTRA delivery pricing. |
| `isReturnOnlyDeliveryType` | Detects return-only product cards that may receive the single `RETURNIN` transport line. |
| `usesSharedDeliveryPricing` | Identifies delivery types that participate in shared indoor or first-step pricing. |
| `shouldZeroBaseDeliveryPrice` | Applies the long-distance rule that zeroes non-XTRA indoor, first-step, and return-only delivery lines over 100 km. |
| `getXtraDeliveryCardIds` | Picks which cards should switch from full delivery price to XTRA delivery pricing. |
| `getOrderHasTransportCovered` | Checks whether any product card already covers transport through indoor or first-step delivery. |
| `getReturnInCardId` | Picks the deterministic return-only card that receives `RETURNIN`, independent of product-card order. |
| `findSelectedReturnSpecialOption` | Resolves the selected return special option for a card. |
| `appendSelectedReturnOption` | Adds the selected return special option, optionally overriding the price to zero when `RETURNIN` carries transport. |
| `findBaseProductOption` | Finds the default product option used when no install, return, or extra option applies. |
| `findDemontOption` | Finds the `DEMONT` option for products that support it. |
| `getAmount` | Resolves the effective quantity for a product card. |
| `getHoursInput` | Resolves the effective labor hours for labor products. |
| `appendCustomSectionItems` | Appends selected custom-section options to the current card breakdown when the section is visible for the selected delivery type. Options from sections without prices (`usePrices: false`) are still added, as 0 kr lines with qty 1, so they show in the calculator. |
| `appendExtraServiceItems` | Appends selected extra services (e.g. utpakking), size brackets and demontering to a card breakdown. Shared by `PHYSICAL`, `LABOR` and `PALLET` products so the checkboxes the card shows always end up priced. |
| `buildItemsForCard` | Builds all delivery, option, custom, and info lines for a single product card, including single-order `RETURNIN` pricing and install-only delivery pricing. |
| `buildProductBreakdowns` | Returns the final product breakdowns used by the booking calculator and pricing display, including read-only WordPress mismatch rows with saved quantities when a card carries an imported price snapshot. |
