# Pricing Snapshot

## Source

- `lib/booking/pricing/snapshot.ts`

## Responsibility

Builds, applies, and compares frozen order pricing snapshots so saved orders keep their original selected product, selected option, discount, delivery, and extra-charge prices until a user chooses to refresh them. Price comparison normalizes price fields to cents so equivalent formats such as `250`, `250.00`, and `25000` do not trigger false price-change warnings.

Since 2026-11-25 the snapshot also stores `includedKm`, the free km the order was priced with (the store's override or the price list's value, see [distance-charges.md](distance-charges.md)). Only the booking app passes it. A snapshot without it was priced before the setting existed and reads as 20 km. Comparisons treat a missing value as 20, so a store's changed value shows up as a price change on its saved orders, and "Use new price" takes the new value.

## Functions

| Function | Description |
| --- | --- |
| `buildOrderPricingSnapshot` | Captures the prices relevant to the selected product cards from the current catalog and price-list settings. The selected return option is frozen both as a special option and as a product option, because the website catalogs keep returns on the product itself (category `return`). Before this, those return prices were never frozen. |
| `applyOrderPricingSnapshot` | Overlays saved prices onto a loaded catalog and price-list settings object. Also returns `includedKm`: the snapshot's value (20 when the snapshot has none), or the passed current value when there is no snapshot. |
| `getSavedOrderPricingSnapshot` | Reads the first saved pricing snapshot from a product-card array. |
| `pricingSnapshotsEqual` | Compares two pricing snapshots with stable key ordering, cents-normalized prices, and current selected snapshot keys so unselected saved option prices do not trigger warnings. |
