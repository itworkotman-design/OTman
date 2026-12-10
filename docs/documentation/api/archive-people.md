# Archive people

Sources: `app/api/archive/people/route.ts`, `app/api/archive/people/folders/route.ts`, `app/api/archive/people/links/route.ts`

For the Archive "People" page. Archive admins only (`requireArchiveMembership` with `requireAdmin`).

- `GET /api/archive/people` — `{ ok: true, folders, linked, toLink, notInArchive, unlinkedItems }` (`archive-people-overview.md`). `503 ACCOUNTING_UNAVAILABLE` with a `message` when the accounting app can't be reached.
- `PUT /api/archive/people/folders` — body `{ key: "employee" | "partner" | "inactive", folderId }`; `400 INVALID_INPUT`, `404 FOLDER_NOT_FOUND`.
- `POST /api/archive/people/links` — body `{ accountingPersonId, mainItemId, mergeItemIds }` (up to 20); links and merges (`archive-people-link.md`). `{ ok: true, notes }`; refusals as `{ ok: false, reason, message }` (400 / 404 / 409); `503 ACCOUNTING_UNAVAILABLE`.
