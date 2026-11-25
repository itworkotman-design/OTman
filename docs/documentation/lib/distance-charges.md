# Distance Charges

## Source

- `lib/booking/pricing/distanceCharges.ts`
- used by `buildCalculatorBreakdownsWithOrderExtras` in `lib/booking/pricing/orderCalculatorExtras.ts`

## Responsibility

Decides how many kilometers are billed on the `KM_FROM_21` (included km–100 km) and `KM_OVER_100` (over 100 km) order-extra lines. Distance up to the **included km** is always free. The included km is 20 unless a store has a different value.

### Included km (per store)

Each store can have its own free distance. `resolveIncludedKm(override, priceListSettings)` picks the value in this order:

1. The user's own override, `Membership.includedKm`, set next to the price lists in the Users modal (`null` means not set).
2. The price list's default, `PriceListSettings.includedKm`, set in the price-list editor ("Included km (free up to)").
3. `DEFAULT_INCLUDED_KM` (20).

Changing a price list's value therefore changes it for every user on that list who has no override. The value is resolved for the order's **customer** membership. That is `customerMembershipId`, or the creator when it is empty. `BookingEditor` reads the override from `/api/auth/order-creators`. `createOrder`, which is used for recurring orders, looks the override up itself.

Saved orders are frozen. The value an order was priced with is stored on its catalog pricing snapshot (`OrderPricingSnapshot.includedKm`, see [pricing-snapshot.md](pricing-snapshot.md)). A snapshot from before this setting existed reads as 20. A changed store value shows up on saved orders as a regular "price changed / use new price" notice. Homepage/website, moving, ServiceModal and transport-request pricing always use 20.

### Old vs. new rule

- **New rule** (orders created on/after `FULL_DISTANCE_KM_PRICING_FROM`, and any unsaved order): once over the included km, every started km of the whole distance is billed. With 20 included, 30 km → 30 and 130 km → 130.
- **Old rule** (orders created before the cutoff): only the started km above the included km are billed. With 20 included, 30 km → 10 and 130 km → 110.

Because the dashboard re-prices existing orders live from `drivingDistance`, `BookingEditor` and `ReadOnlyOrderModal` pass `useFullDistanceKmPricing: usesFullDistanceKmPricing(order.createdAt)`. They also pass `includedKm` from the applied pricing snapshot. Server-side new-order paths (site transport request, `computeFullOrderTotal` for recurring orders) use the default rule (`true`). The subcontractor km line uses the same quantity.

## Functions

| Function | Description |
| --- | --- |
| `getFullChargeableKilometers(km, includedKm = 20)` | New rule: `0` at or below the included km, otherwise the whole distance rounded up to the started km. |
| `getStartedChargeableKilometers(km, includedKm = 20)` | Old rule: the started km above the included km. |
| `usesFullDistanceKmPricing` | `true` for orders with no/invalid `createdAt`, or created at/after `FULL_DISTANCE_KM_PRICING_FROM`. |
| `normalizeIncludedKm` | Turns a number or string into a whole number clamped to 0–100. Returns `null` when the value is empty or invalid. |
| `resolveIncludedKm` | User override → price-list value → `DEFAULT_INCLUDED_KM`. |
