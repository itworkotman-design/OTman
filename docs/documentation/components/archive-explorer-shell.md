# app/_components/Dahsboard/archive/explorer/ArchiveExplorerShell.tsx

Windows Explorer-style frame around every archive page. It is mounted by `app/(User)/dashboard/archive/layout.tsx`.

- Wraps everything in `ArchiveExplorerProvider` (see `archive-explorer-context.md`).
- **Desktop:** a fixed, resizable navigation pane (`ArchiveTreePane`) sits next to the dashboard sidebar. You can drag or arrow-key its edge to resize it (180–480 px; double-click resets it). A sticky `ArchiveToolbar` sits above the content.
- **Below `lg`:** the pane becomes a slide-in drawer, opened from the toolbar's pane button and closed on navigation.
- Pane width and open state are kept in `localStorage` (`archive.explorer.paneWidth` / `paneOpen`) via `useSyncExternalStore`.
- **Back/Forward:** mirrors archive navigation with `history.ts`. A `popstate` listener flags browser back/forward, and the buttons call `router.back()`/`router.forward()`.
- **Location:** uses the location the current page published if its pathname matches. Otherwise it uses `fallbackLocation(pathname)`.
- **Alt+↑** goes Up one level.
- **Refresh** (`refreshAll`) clears the tree cache and remounts the page content via a `key`.
- Renders only the bare page when the user has no ARCHIVE access.
