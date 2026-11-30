# `app/_components/Dahsboard/archive/inheritedAccess.ts`

## Purpose
Turns the permissions GET's `effectiveAccess` (from `lib/docArchive/folderAccessList.ts`) into what `FolderSharingPanel` shows. The panel's own rules list covers only rules set on the folder/item itself, so anyone who can open it only because a **parent folder** shares it with them (directly or through a group) would otherwise be missing. The list view's "users" count includes them, so without these rows an item could look owner-only while showing "7 users".

## Functions
### `inheritedAccessRows(entries)`
Returns the non-local entries whose source is `direct` or `group`, labeled "From parent folder" in People and groups. Company Admin/Viewer defaults are excluded because they have their own section. Each row's menu offers "Remove from this item/folder". That sends a user deny on this target only (`effect: "deny"` on the permissions POST), so the person keeps their access to the parent folder.

### `usersWithAccess(entries)`
Everyone with effective access, however they got it. "Add access" filters these people out so nobody can be added twice.
