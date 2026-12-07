# Archive search (search box + results page)

Files:
- `app/_components/Dahsboard/archive/ArchiveSearchBar.tsx` — the search box. It sits in the explorer tree pane on desktop and on the archive root page on mobile.
- `app/_components/Dahsboard/archive/searchResults.ts` — shared types and helpers for the dropdown and the page.
- `app/(User)/dashboard/archive/search/page.tsx` — the search results page.

Both use `GET /api/archive/search-tree` (see `docs/documentation/api/archive-search-tree.md`).

## ArchiveSearchBar
- Typing shows a live dropdown after a 250 ms debounce. It lists folders and items matched by name, description or code, plus matches "In files & fields".
- **Enter** or the **"See all results for …"** row at the bottom of the dropdown opens `/dashboard/archive/search?q=<query>[&scope=<folderId>]`. The dropdown closes and the typed text stays in the box. **Escape** closes the dropdown.
- `scopeFolderId` limits the search to that folder's subtree, and the scope is carried over to the results page.

## Results page (`/dashboard/archive/search`)
- Reads `q` and `scope` from the URL and calls `search-tree` with `mode=page` for the larger caps.
- Shows folders first, then items. Each item is one row, with its content matches (text, title, text fields, files/images, spreadsheet cells) listed under it.
- Matched text is highlighted.
- Has its own search input, which pushes a new URL when submitted.
- A scoped search says which folder it searched in and links to the same search across the whole archive.
- When a result list reaches the page cap, the page says so and suggests a more specific search. There are no cursors or "load more".
- This page replaced an older search page with name and status filters. Its API routes (`/api/archive/search/folders|items`) were removed.

## searchResults.ts
- `archiveSearchHref(query, scope)` — the results-page URL, or `null` for an empty query.
- `groupSearchResults(results, matches)` — returns folders plus one group per item. Items matched by name come first, then items matched only by content. Also returns the total hit count.
- `highlightParts(text, query)` — splits text around case-insensitive matches. Loose server matches (spaces, dashes and commas are ignored) are not highlighted.
- `matchSectionType` and `matchSnippet` — the icon and one-line text for a content match.
