# Line Key

## Source

- `lib/booking/pricing/lineKey.ts`

## Responsibility

Gives each priced line a stable key, used to store and apply the calculator's "Set to 0" choices (`nulledLineKeysForCustomer` / `nulledLineKeysForSubcontractor` on a product card). The calculator and the stored order items must produce the same key for the same line.

## Functions

| Function | Description |
| --- | --- |
| `computeLineKey` | `opt:<optionId>` when there is an option id, else `code:<code>`, else `null`. Used by the calculator (`engine.ts`). |
| `computeOrderItemLineKey` | The key of a stored order item, matched to the calculator's key. A `delivery_type_price` line is `code:XTRA` when it carries the XTRA special option's id, otherwise `code:<optionCode>`. A `custom_section` line is `code:<optionCode>`. Anything else uses `computeLineKey`. Used by `applyNulledLineKeys` and the GSM `(DISCOUNTED)` marker. |

## Constants

- `DELIVERY_TYPE_PRICE_SOURCE` / `CUSTOM_SECTION_SOURCE`: the `rawData.source` tags `buildOrderItemsFromCards` writes on those lines.
