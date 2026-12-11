# Archive item: Person card and rename

Sources: `app/api/archive/items/[itemId]/person/route.ts`, `app/api/archive/items/[itemId]/name/route.ts`

- `GET /api/archive/items/:itemId/person` — `{ ok, card, canEdit }`; card null for an item with no person (`archive-person-card.md`). `?reveal=1` shows the whole fødselsnummer to archive admins only. `503 ACCOUNTING_UNAVAILABLE` with a `message`.
- `PATCH /api/archive/items/:itemId/person` — archive admins. Body: any of `name`, `email`, `phone`, `nationalId`, `orgNumber`, `invoiceEmail` (strings trimmed, `""` or null clears; name never blank; anything else `400 INVALID_INPUT`). `{ ok, card }`; `404 NOT_LINKED`; Accounting's refusals pass through with their status and `message`.
- `PATCH /api/archive/items/:itemId/name` — renames an item. For a linked person's item the person in Accounting is renamed too: the item first (Archive checks the user may), then Accounting; when Accounting refuses, the item gets its old name back and the refusal is returned (`503 ACCOUNTING_UNAVAILABLE`, or Accounting's own).
