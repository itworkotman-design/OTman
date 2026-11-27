# app/_components/Dahsboard/archive/EntityCodeLine.tsx

## Responsibility

The line under a folder or item page title (FolderView, ItemView): the display code (e.g. `1.2F.3`) as a small monospace chip, followed by the description.

- **Why:** the code used to show only in the breadcrumb, which moved to the explorer's address bar. The archive search matches codes, so seeing the code is how you find a folder or item again.
- **Copying:** `select-all` lets one click select the whole code.
- **Shared links:** pages opened through a shared link (`linkMode` "sharedId") have no code path, so only the description shows there.

Both pages now use a three-column header: the title centred, and the edit/settings buttons at the right edge.
