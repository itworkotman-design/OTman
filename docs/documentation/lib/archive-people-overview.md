# Archive people: overview

Source: `lib/docArchive/people/overview.ts`

What the Archive "People" page shows. Only folders and items the user can view are listed (an item is visible when its folder is, as in the archive search).

- `loadVisibleTree(companyId, tenantId, userId)` — every viewable folder's path (`folderPath(id)`, null when hidden or under a deleted folder) and every active, viewable item as `{ id, name, folderId, folderPath, href }`.
- `loadPeopleFolders(companyId, folderPath)` — the `ArchivePeopleFolders` row's three folders as `{ id, path }`, null when unset or not viewable.
- `loadPeopleOverview(companyId, tenantId, userId)` — `{ folders, linked, toLink, notInArchive, unlinkedItems }`: the accounting app's people (`accounting-people-client.md`) split into linked (with their item, null when gone), those with name matches among the unlinked items (`archive-people-match.md`; items already in a people folder first), and the rest. Throws `AccountingPeopleError` when the accounting app can't be reached.
