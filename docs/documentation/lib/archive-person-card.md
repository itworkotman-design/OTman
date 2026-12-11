# Archive people: Person card

Source: `lib/docArchive/people/personCard.ts`

The Person card on a linked Archive item. The details live in OtmanAccounting only: they're read from it each time and saved straight to it (`accounting-people-client.md`), so a change on either side shows on the other at once.

- `maskNationalId(id)` — `"050193 *****"`: the birth date only.
- `loadPersonCard(ctx, itemId, { reveal })` — `{ person, nationalIdMasked, itemChanged, itemPath }`, or null when the item isn't linked or this user can't open it. Masks the fødselsnummer unless `reveal`. When Accounting changed the person while Otman wasn't told, it puts the item in step (`archive-people-sync.md`); `itemPath` is the item's new address after a move.
- `savePersonCard(ctx, itemId, input)` — saves the details in Accounting, then puts the item in step (a new name renames it).

Both throw `AccountingPeopleError` (Accounting's refusals, or `UNAVAILABLE`).
