# lib/docArchive/folderCodes.ts

Stable display codes for archive folders and items (`1`, `1.2F`, `1.2F.3`). Codes live in OTman's own schema (`ArchiveFolderCode` / `ArchiveItemCode`), because the archive package's tables have no room for host fields.

- Each folder/item gets a `localSeq` once, from a per-parent counter (`ArchiveSequenceCounter`). Deleting a sibling never renumbers anything.
- A full code is rebuilt on every read from the live parent chain plus each `localSeq`. A missing segment shows as `?`.
- Archive folder sections (named groups of folders/items) were removed on 2026-12-07. Migration `20261207150000_drop_archive_sections` drops the `ArchiveSection` table and the `sectionId` columns on `ArchiveFolderCode`, `ArchiveItemCode` and `ArchiveItemShortcut`. Item content sections (`ArchiveItemContentSection`) are a different feature and are unaffected.

## Functions

- `nextLocalSeq(scope, companyId, tenantId, parentFolderId)`: hands out the next number for a folder's folders or items (root when `parentFolderId` is null).
- `assignFolderCode(companyId, tenantId, folderId, parentFolderId)` / `assignItemCode(companyId, tenantId, itemId, folderId)`: called once on create.
- `reassignFolderCode(...)` / `reassignItemCode(...)`: after a move, give the entry a fresh `localSeq` in its new parent so it can't collide with an existing sibling.
- `getFolderCodes(companyId, tenantId, folderIds)` / `getItemCodes(companyId, tenantId, items)`: full display codes, batched.
