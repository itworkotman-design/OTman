# lib/docArchive/resetArchiveEntity.ts (+ entityReset.ts)

## Responsibility

Deleting an archive folder or item clears what hangs off it. Restoring one resets it, and everything inside it, to how a brand-new one would be. Content (sections, files, text, names, codes) is never touched.

**Scope:** the entity itself, plus every descendant folder and item that isn't deleted on its own. The archive package only marks the deleted folder itself; its contents just become unreachable. A descendant that was deleted separately gets the same treatment on its own restore.

## clearDeletedEntity(ctx, kind, id)

Called by `DELETE /api/archive/{items,folders}/[id]` after a successful soft delete. It removes:

- the subtree's reminders and their dashboard occurrences, plus the legacy single-reminder notes
- everyone's Quick access pins (`archive_folder_pins` / `archive_item_pins`)
- shortcuts in other folders that point at items in the subtree (`ArchiveItemShortcut`). Shortcuts that live inside a deleted folder stay with it.

## resetRestoredEntity(ctx, role, kind, id) → failures

Called by `POST /api/archive/{items,folders}/[id]/restore` after a successful restore. The response carries `resetFailures`, since the restore itself has already succeeded at that point. It:

1. Runs the delete-time clean-up again, which covers anything deleted before this existed.
2. Deletes all tags (`archive_folder_tags` / `archive_item_tags`).
3. Rebuilds sharing the way creation does, following `planPermissionRebuild` (pure, unit-tested). Person and group allows, blocks and an Admin freeze all go:
   - a top-level folder: the restorer gets every action (like a new top folder's creator), plus the default Admin access
   - a subfolder: the restorer gets the folder creator capabilities, plus a copy of its parent's sharing (`listCopyableParentRules`)
   - each descendant folder: a copy of its own parent's, top-down
   - items: nothing of their own; they inherit from their folder, like a new item

   Each target is rebuilt grant-first: blocks are lifted, the wanted rules are granted while the old access still works, and then the old rules that aren't wanted are revoked (`rulesToRevoke`; raw `revokedAt`, like `adminDefaultAccess.ts`). If any grant fails, the old rules are kept and the failure is reported, so nobody gets locked out. Revoking first locked the restorer out during testing, so the order matters.
4. For every folder and item in the subtree:
   - sets status to Active (first, because owner and dates can't change while archived)
   - makes the restorer the owner
   - clears the due and expiry dates

The vendored archive-UI lab (`/api/archive/ui-bridge/rpc`) deliberately calls the raw package and doesn't do any of this.
