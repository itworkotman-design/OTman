# Archive people: files for Accounting

Source: `lib/docArchive/people/accountingFiles.ts`

The files on a person's linked Archive item, for the Documents section of their page in OtmanAccounting (Finance users, whether or not they have access in Archive). Read as the link's creator, or an owner / admin (`archive-people-sync.md`). Only that one item's files are ever given out.

- `listLinkedPersonFiles(companyId, accountingPersonId)` — `{ item: { id, name, path }, sections: [{ id, label, files }] }` in the item's order (Files / Images sections; the link's contracts section is "Contracts"); a file whose section is gone is under "Other files" (id null), last. Null when not linked, linked in another company, or the item is gone.
- `readLinkedPersonFile(companyId, accountingPersonId, fileId)` — `{ fileName, mimeType, sizeBytes, content }`, or null when the file isn't on that item.
