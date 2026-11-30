# Driver Normalization

## Source

- `lib/orders/driverNormalization.ts`

## Responsibility

Provides the shared driver-name normalization used by archive options, filtering, table display, and exports. It resolves names against `lib/orders/knownDrivers.ts`, accepts a unique one-character spelling error, and preserves unmatched names. Blank, zero, and dash-only values are treated as no driver. Dispatchers separate drivers with anything, so every comma, slash, semicolon, plus, ampersand, hyphen, dot, underscore, whitespace, and the words `and`/`og`/`un` split a value: `Otto Gints`, `Edijs-matiss` and `-marcis. sami` become one driver per name. Single-letter leftovers (initials such as `Ronalds A H`) are dropped. Known names/aliases that contain a space (`Rais team`, `Vadims Pjankovs`, `Nordline AS`, see `knownDrivers.ts`) are matched on the whole word window first so they stay whole; that match tolerates 1 edit (keys of 5+ letters) or 2 edits (10+ letters), so `Raris team` and `edvard zabolotni` still resolve. A name with a surname must be added as a multi-word alias there, otherwise it splits into two entries. Two drivers written with no separator (`Ottopajuris`, `GintsRitvars`) are expanded via `RUN_TOGETHER_DRIVERS` in the same file.

## Functions

| Function | Description |
| --- | --- |
| `cleanDriverName` | Trims a driver value and collapses repeated whitespace. |
| `isNoDriverValue` | Identifies blank, zero, and dash-only no-driver values. |
| `normalizeDriverKey` | Builds a lowercase alphanumeric key for driver comparisons. |
| `hasAtMostOneEdit` | Checks whether two normalized keys differ by no more than one edit. |
| `tokenizeDriverValue` | Splits a raw driver value on every separator, dropping connector words, no-driver values and single letters. |
| `findMultiWordDriver` | Matches a window of words against the known multi-word names/aliases, tolerating small typos (`editDistance`). |
| `areDriverNamesEquivalent` | Matches exact normalized names and eligible one-edit spelling variants. |
| `formatUnknownDriverName` | Produces consistent casing for unmatched single-case names while preserving mixed-case values. |
| `splitDriverValue` | Splits a stored value into one or more driver-name parts and removes a leading dash marker. |
| `getExactKnownDriver` | Resolves a configured id, canonical name, or alias without fuzzy matching. |
| `getKnownDriver` | Resolves an exact match or a unique one-character spelling variation. |
| `resolveDriverParts` | Converts a stored single- or multi-driver value into deduplicated canonical and unmatched parts. |
| `getKnownDriverFilterOptions` | Returns the canonical TypeScript registry as filter options. |
| `getDriverFilterOptions` | Builds filter options from stored order `driver` values: known drivers (including spelling variants) by canonical id, other names once by their formatted label, sorted by label. |
| `matchesDriverFilter` | Matches an order when any resolved driver equals the selected canonical driver, or applies the no-driver sentinel. |
| `matchesDriverFilters` | Multi-driver archive filter: an order matches only when it has every picked driver (one pick = all orders with that driver, alone or with others; two picks = only orders with both). An empty list matches everything; the no-driver sentinel is exclusive. |
| `getDriverDisplayLabel` | Joins resolved drivers into one canonical display label or returns the supplied no-driver label. |
