# Archive people: folders

Source: `lib/docArchive/people/folders.ts`

The folders people's items go to (`ArchivePeopleFolders`, one row per company): new employees, new partners, and people who stopped working.

- `isPeopleFolderKey(value)` — `"employee" | "partner" | "inactive"`.
- `setPeopleFolder(ctx, key, folderId)` — saves one of them; false when the folder is gone or the user can't open it.
