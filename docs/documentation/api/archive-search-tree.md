# app/api/archive/search-tree/route.ts

`GET /api/archive/search-tree?q=<query>[&scope=<folderId>][&mode=page]`. Any archive member can call it.

- Runs `searchArchiveTree` (folder/item name, description and display code) and `searchArchiveContent` (item content) in parallel. Returns `{ ok, results, matches }`.
- `scope` limits the search to that folder's subtree.
- `mode=page` uses the search results page's larger caps. Any other value, or none, uses the dropdown caps. The caps live in `lib/docArchive/searchLimits.ts` (`searchLimitsFor`, `parseSearchMode`).
- Results are filtered to folders the user can view. An item's visibility comes from its folder.
