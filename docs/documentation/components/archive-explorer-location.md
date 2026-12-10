# app/_components/Dahsboard/archive/explorer/location.ts (+ history.ts)

Pure logic behind the archive explorer chrome. Tested in `location.test.ts` and `history.test.ts`.

## location.ts

- `ArchiveLocation` fields:
  - `crumbs`: `{ key, label, href|null, folderId|null }`
  - `upHref`
  - `folderId`: the search scope
  - `code`: the dotted code for typed-address mode
  - `expandFolderIds`
  - `hint`
- `buildCodeLocation({ path, codePath, current })`: for the code-path folder and item views.
  - A run of hidden ancestors collapses into one non-clickable "…".
  - Up skips to the nearest visible ancestor, or the root.
  - Tree expansion stops at the first hidden ancestor.
- `buildSharedLocation(...)`: "Shared with me › name". Up goes to `/dashboard/archive/shared`.
- `buildShortcutLocation(...)`: places the shortcut in its target folder.
- `fallbackLocation(pathname, locale, nameForCode)`: a URL-only location.
  - Static pages (`people`, `recoverable`, `search`, `shared`, `ui-lab`, `shortcut`) get one crumb.
  - Code paths get one crumb per code level.
  - `/settings` adds a Settings crumb, and Up returns to the entity.
- `parseAddressInput(text)`: turns typed input into an in-app archive href, or null. Only ever returns `/dashboard/archive/...`.
- `treeExpansionKeys(rootKey, ids)`: builds the nested tree node keys.
- `addTargetFor(pathname, location)`: where the toolbar's "+" New button adds. At the root (`/dashboard/archive`) it returns `{ folderId: null, kinds: ["folder"] }`; for a location with a `folderId` it returns that folder plus `["folder", "item"]`, with the folder's tree key (or `archive` when its tree path isn't known). It returns `null` under `/shared` and when there is no folder.

## history.ts

- `visitArchivePath(state, path, viaPop)`:
  - A popstate onto the previous or next entry moves the cursor.
  - Anything else pushes and drops the forward entries.
- `canGoBack` / `canGoForward`.
