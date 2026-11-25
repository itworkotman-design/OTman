# app/_components/Dahsboard/archive/explorer/ArchiveToolbar.tsx

Command bar above archive content.

- **Buttons:** nav-pane toggle, Back, Forward, Up (`location.upHref`) and Refresh. Up and Refresh are hidden below `sm`.
- **Address bar:** a fixed "Archive" crumb followed by `location.crumbs`.
  - Each crumb with a `folderId` has a ▸ dropdown listing that folder's subfolders. It reads from the explorer children cache and loads on demand.
  - Long paths scroll so the deepest crumb stays visible.
  - `location.hint` (e.g. "(in Parent)" for shared entries) is shown after the crumbs.
  - The copy-link button (`CopyUrlButton`) is at the right end.
- **Typed address:** clicking the empty part of the bar switches to a text input pre-filled with the dotted display code. Enter navigates via `parseAddressInput` (accepts `53.1F`, `53/1F` or a pasted archive URL); an invalid code turns the border red. Esc or blur cancels.
