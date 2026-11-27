# app/_components/Dahsboard/archive/explorer/ArchiveToolbar.tsx

Command bar above archive content.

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
