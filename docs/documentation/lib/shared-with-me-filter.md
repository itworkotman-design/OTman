# lib/docArchive/sharedWithMeFilter.ts

Keeps "Shared with me" limited to content the user can't reach by browsing from the archive root. It is used by `GET /api/archive/shared-with-me`, after `listDirectlyGrantedTargets` (in `sharedWithMe.ts`) and the per-target `readFolder`/`readItem` checks.

- `isReachableByBrowsing(path)`: returns true when every entry of a folder path is visible. The path is the one from `archive.getFolderPath`: root first, ending with the folder itself. A null or empty path, meaning the path lookup failed, counts as not reachable.
- `excludeBrowsableTargets({ folders, items, getPath })`: drops folders whose parent folder is reachable, and items whose folder is reachable. Each container folder's path is looked up only once.
- **Why:** a direct grant on something already visible in the user's tree (for example, someone shares a subfolder of a folder they can already open) shouldn't duplicate it under "Shared with me".
