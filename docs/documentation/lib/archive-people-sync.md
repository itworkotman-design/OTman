# Archive people: keeping the item in step

Source: `lib/docArchive/people/sync.ts`

A linked person's Archive item (`ArchivePersonLink`) follows them in OtmanAccounting: it's named after them, and sits in the employee / partner folder, or the stopped-working one once they're inactive (`ArchivePeopleFolders`). An item someone put outside the three people folders isn't moved. There may be no signed-in user (Accounting's call), so changes are made as the first member allowed to: the user asked for, the link's creator, then owners, then admins.

- `plannedItemChanges(person, item, folders)` — pure: `{ name, folderId }` to change, null for none.
- `archiveActors(companyId, preferred)` — archive contexts for active members with archive access, in the order above.
- `asFirstAllowed(actors, op)` — the first actor `op` returns non-null for.
- `syncLinkedItem(link, person, preferredUserIds)` — renames / moves the item. `{ ok, renamed, moved }`; `ok: false` when no one could open the item.

Runs from `POST /api/integrations/accounting/people/:id/sync` (`accounting-people.md`), and when the Person card is opened or saved (`archive-person-card.md`).
