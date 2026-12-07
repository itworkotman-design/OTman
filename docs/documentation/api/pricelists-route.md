# Price Lists API

## Source

- `app/api/products/pricelists/route.ts`

## Responsibility

Lists the active price lists and creates new ones (copied from an existing list).

## Functions

| Function | Description |
| --- | --- |
| `GET` | Without a query it returns every active list, for Owner/Admin only (`requireFullAccessMembership`). With `?mine=true` it returns the caller's own lists: a plain User gets only the lists assigned to their membership, while an Owner or Admin gets every active list, because admins book on all of them. |
| `POST` | Creates a price list (Owner/Admin only), copying the source list's special options, product configs and delivery prices, and adding the automatic XTRA options when they are missing. |
