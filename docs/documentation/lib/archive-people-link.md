# Archive people: linking

Source: `lib/docArchive/people/link.ts`

Links a person in OtmanAccounting to their one Archive item (`ArchivePersonLink`).

- `linkPerson(ctx, { accountingPersonId, mainItemId, mergeItemIds })` — refuses (`{ ok: false, status, reason, message }`) a person or item that is already linked, an item that's gone or can't be opened, or an item picked twice. Otherwise:
  1. makes the link;
  2. merges each other item into the main one: copies its files into a new Files section (saved as the link's `contractsSectionId`, file descriptions kept), moves its reminders, carries its due / expiry date over when the main item has none, and soft-deletes it (to Recoverable). A file that can't be copied leaves that item untouched;
  3. moves the main item to the employee / partner folder (stopped-working folder for an inactive person) unless it's already in one of the three people folders;
  4. copies the email and fødselsnummer from the items' text fields to the accounting app where it has none (an email is still copied when the number is refused).
  Problems in steps 2–4 don't undo the link; they come back in `{ ok: true, notes }`. Throws `AccountingPeopleError` when the accounting app can't be reached before the link is made.
