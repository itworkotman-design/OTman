# app/_components/Dahsboard/archive/explorer/TreeRowMenu.tsx (+ useEntityActions.tsx, entityActions.ts)

The ⋯ menu on folder and item rows in the archive explorer tree. It appears on hover, and is always visible on touch devices.

## Actions

- **Rename, Move to folder, Pin/Unpin, Add shortcut (items only), Delete, Share (copy link).** Shortcut rows get Move to folder, Remove shortcut, Go to source and Share instead.
- **Who sees what:** viewers get Pin and Share; archive admins get everything. Rows under "Shared with me" only get Share.
- **Move to folder** sits alongside dragging (see `archive-tree-dnd.md`), because dragging doesn't work on touch screens.
  - It opens `MoveEntityModal`, which now passes the destination folder to `onMoved`.
  - If the open page is the moved entry or inside it, the menu reloads the destination listing and `router.replace`s to the new code path (`hrefAfterMove`), like dragging does.
- **Placement:** the menu is portalled to `<body>`, measured off-screen first, then placed with `placeMenu` (`menu-placement.md`). It opens below the ⋯ button, or flips above it near the bottom of the screen.

## Shared code

- `entityActions.ts` → `entityActionKeys(...)` is a pure function, unit-tested, that decides which actions a row offers.
- `useEntityActions.tsx` holds the handlers, labels, icons and modals for those actions (rename, move and shortcut modals). Both the main list's `PillActions` and this menu use it.
- Options specific to the tree menu:
  - `canCopy: true`: Copy link is admin-only in the main list, but available to everyone in the tree.
  - `only`: limits the menu to the tree's subset of actions.
  - `onDeleted`: if you delete the page you're on, or something it lives in, navigates up.

## Rendering

- The menu and its modals are portalled to `<body>`, so the pane's scroll container can't clip them and the dashboard sidebar can't cover them.
- The menu closes on outside click, Escape, scroll or resize. It stays open after Copy so "Copied!" stays visible.

## After an action

- `onChanged` calls `explorer.reloadLoadedChildren()` to refetch every listing the tree has loaded.
- It then calls `notifyArchiveContentsChanged([...keys, id])`, so the open FolderView or ItemView refetches quietly.
- Pin toggles patch the stars in the tree's cache through `useArchivePinChanges` in the explorer context.

## Add shortcut (tree and folder page)

- Works like Windows "Create shortcut": it creates the shortcut immediately in the item's own folder (`POST /api/archive/items/:id/shortcut`). There's no folder-picker dialog.
- A toast says to drag the shortcut where it should go.
- This uses the `shortcutHere: { folderId, sectionId }` option in `useEntityActions`. The tree passes the item's folder (no section). The folder page's rows (FolderView → EntityPill → PillActions) pass the open folder and the item's own section, so the shortcut shows up in the same section as the item. Callers that pass no `shortcutHere` still open `ShortcutEntityModal`.
- Feedback messages come from `shortcutInPlaceMessage` in `entityActions.ts` (unit-tested). The toast is the explorer's; outside the explorer only errors are shown, as an alert.
- Server side, `lib/docArchive/shortcuts.ts` no longer refuses a shortcut in its source item's folder:
  - `createItemShortcut` no longer returns `SAME_FOLDER`.
  - `moveItemShortcut` no longer returns `SOURCE_FOLDER`.
  - `listInjectedShortcuts` no longer hides such shortcuts.
- The toast is shared with drag and drop through `useTreeDnd().notify`.

## Move to folder for shortcuts

- Admins get "Move to folder" on shortcut rows, both in the main list's row actions and in the tree's ⋯ menu.
- It opens `MoveEntityModal` with `kind="shortcut"`, which calls `PATCH /api/archive/shortcuts/:id` with `{ folderId, sectionId }`. That moves only the shortcut, never its source item.
- `moveItemShortcut` takes an optional `destinationSectionId`, validated with `sectionBelongsToScope` (`INVALID_SECTION` if it isn't in the destination). Drag and drop still uses Ungrouped.
- This gives touch devices a way to move the shortcuts that the tree's Add shortcut creates.

## New folder / New item

- Folder rows in the real archive tree (Archive and Quick access) get **New folder** and **New item** at the top of the menu, above a divider. Archive admins only.
- They never show on item or shortcut rows (items can't hold anything), or on rows under "Shared with me".
- The **Archive** root row has its own ⋯ menu (`TreeRootMenu`) with just **New folder**, since the root holds no items of its own. Admins only; viewers see no ⋯ there.
- Both open `TreeAddEntityModal` (see `tree-add-entity-modal.md`), which skips the Folder/Item picker and goes straight to that form.

## Functions

- `TreeRowMenu(props)`: builds the row's actions (`useEntityActions`) plus the add entries, and renders them in `TreeMenu`. Takes `treeKey` so the row can be expanded after a create.
- `TreeRootMenu({ locale, treeKey })`: the Archive root row's menu ("New folder" at the root).
- `useAddActions({ enabled, folderId, treeKey, locale })`: the "New folder" / "New item" entries and the modal they open. No "New item" when `folderId` is null (root).
- `useIsArchiveAdmin()`: true when the current user is an archive admin.
- `TreeMenu({ locale, groups, modals })`: the ⋯ button and portalled popup (placement, closing rules). Renders action groups with a divider between non-empty groups. Modals stay mounted even when there are no actions.
