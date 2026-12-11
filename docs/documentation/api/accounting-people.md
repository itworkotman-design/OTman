# Accounting people (a person's Archive item)

Sources: `app/api/integrations/accounting/people/[personId]/files/route.ts`, `.../files/[fileId]/route.ts`, `.../sync/route.ts`

For the OtmanAccounting app (`authenticate-accounting-request.md`, key `ACCOUNTING_API_KEY`). `personId` is the person's id in Accounting (`ArchivePersonLink.accountingPersonId`).

- `GET .../files` — `{ ok, linked: true, item: { id, name, path }, sections }` or `{ ok, linked: false }` (`archive-people-accounting-files.md`). `503 SERVICE_UNAVAILABLE` on failure.
- `GET .../files/:fileId` — the file as a download; `404 FILE_NOT_FOUND` unless it's on the person's item.
- `POST .../sync` — body `{ otmanUserId? }`: the person changed in Accounting; Otman reads them back and renames / moves their item (`archive-people-sync.md`). `{ ok, linked, renamed, moved }`; `{ ok, linked: false }` when not linked; `503 ACCOUNTING_UNAVAILABLE` when Accounting can't be read back.
