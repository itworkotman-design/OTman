# app/_components/Dahsboard/archive/explorer/ArchiveToolbar.tsx

Command bar above archive content.

- **Blue "+ New" button (`ArchiveAddButton.tsx`):** archive admins only, greyed out when disabled, left of the nav-pane toggle. It picks the target with `addTargetFor` (`location.ts`) from where you are:
  - At the archive root, the menu offers only "New folder".
  - Inside a folder, or on an item (which uses the item's folder), it offers "New folder" and "New item".
  - It is disabled under Shared with me and on pages without a folder (search, recoverable, a location still loading).
  - It opens the tree menu's `TreeAddEntityModal`, portalled to `<body>` because the toolbar's backdrop blur would otherwise contain the modal's fixed overlay. After a create, the tree row expands and the open page refreshes.
- **Buttons:** nav-pane toggle, Back, Forward, Up (`location.upHref`) and Refresh. Up and Refresh are hidden below `sm`.
- **Address bar:** a fixed "Archive" crumb followed by `location.crumbs`.
  - Each crumb with a `folderId` has a ▸ dropdown listing that folder's subfolders. It reads from the explorer children cache and loads on demand.
  - Long paths collapse Explorer-style, in two steps:
    - First the root crumb drops its "Archive" label. Its archive icon always stays.
    - Then the crumbs right after it hide into a "…" button next to the icon. Its menu (`HiddenCrumbsMenu`) links each hidden folder. As many of the deepest crumbs as fit stay visible.
    - The icon-only root is measured as the last child of the measuring copy.
    - The fit is computed by `fitCrumbs` in `fitCrumbs.ts` (tested), from widths measured in an invisible, `inert` copy of the full row (`data-crumb-measure`).
    - A `ResizeObserver` re-fits on every bar or crumb size change: phone, a narrower window, or the nav pane opening.
    - The last crumb is never hidden; if it alone doesn't fit, its label truncates.
    - The crumb menus' anchor lookup skips the measuring copy (`:not([data-crumb-measure] *)`).
  - `location.hint` (e.g. "(in Parent)" for shared entries) is shown after the crumbs.
  - The copy-link button (`CopyUrlButton`) is at the right end.
- **Typed address:** clicking the empty part of the bar switches to a text input pre-filled with the dotted display code. Enter navigates via `parseAddressInput` (accepts `53.1F`, `53/1F` or a pasted archive URL); an invalid code turns the border red. Esc or blur cancels.
