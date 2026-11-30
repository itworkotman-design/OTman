# `lib/docArchive/shareActions.ts`

## Purpose
Decides which actions a direct user rule from the folder/item permissions POST (`lib/docArchive/permissionsHandlers.ts`) covers.

## Functions
### `shareRuleActions({ effect, explicitActions, level })`
- Explicit `actions` in the request are used as-is.
- `allow`: by Archive level. Admin gets the full default bundle (`ARCHIVE_DEFAULT_ADMIN_ACTIONS`); Viewer gets `view` only.
- `deny`: every action in the default bundle, whatever the person's level. Inherited grants (for example the legacy per-user grants on old root folders) can carry more than the person's level implies, and a view-only deny would leave the rest in place.
