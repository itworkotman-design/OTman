# Invite Create API

## Source

- `app/api/auth/invites/create/route.ts`

## Responsibility

Receives dashboard invite requests, normalizes the request body, and delegates invite creation and delivery to the auth helpers.

## Functions

| Function | Description |
| --- | --- |
| `getClientIp` | Reads the first forwarded IP address from the request headers when present. |
| `parsePermissions` | Filters request permission values down to the supported booking permissions. |
| `POST` | Validates session and tenant context, forwards the invite payload to the invite helper, and now includes the optional profile address and sidebar appearance fields in the invite seed data. |

The body may also carry `dashboardSections` and `accountingSections` (`[{ section, enabled }]`, the full set), which are passed to `createInvite` and applied when the invite is accepted.

`priceListIds` (string array) carries every chosen price list; the older single `priceListId` field still works.
