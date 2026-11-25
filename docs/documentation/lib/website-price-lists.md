# Website Price Lists

## Source

- `lib/products/websitePriceLists.ts`

## Responsibility

Identifies public-website price lists by name (contains "Website", any case) and groups them apart from the booking price lists on the edit-prices page. `hasEnglishDescriptionColumn` shares the same rule.

## Functions

| Function | Description |
| --- | --- |
| `isWebsitePriceList` | True when a price-list name contains "website" (case-insensitive). |
| `pickerPriceLists` | Lists to offer in a picker (users page price-list assignment): regular lists plus only the website lists already assigned, so website lists show up only for the website user. The admin create-order picker drops website lists entirely. |
| `splitWebsitePriceLists` | Splits a list of price lists into `{ regular, website }`, keeping each group's order. |
