# Archive people page

Source: `app/(User)/dashboard/archive/people/page.tsx`

`/dashboard/archive/people`, "People" in the archive tree (admins, above Recoverable). Links the people in OtmanAccounting to their one Archive item (`api/archive-people.md`).

- `ArchivePeoplePage` — Folders (new employees / new partners / stopped working, picked with `DestinationPicker`), To link, Not in Archive, Linked. Problems after a link show in an amber list; success in a `SaveToast`.
- `SuggestionRow` — a person with the items that match their name; exact matches ticked (or the first one). One ticked: **Link**; more: **Merge and link** (into the first).
- `PickRow` — a person with no match: pick any unlinked item, grouped by folder, then **Link**.
- `PersonName` — the name, with "Partner" / "Stopped" after it.
