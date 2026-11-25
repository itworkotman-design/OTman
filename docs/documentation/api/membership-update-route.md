# Membership Update API

## Source

- `app/api/auth/memberships/[membershipId]/update/route.ts`

## Responsibility

Updates the editable user-profile fields and membership-level permissions for an existing company membership. Replaced managed logos are cleaned up from either legacy public storage or S3 storage.

## Functions

| Function | Description |
| --- | --- |
| `parseOptionalString` | Normalizes optional text input into a trimmed string or `null`. |
| `parseEmail` | Normalizes the email field into a trimmed lowercase value or `null`. |
| `parsePermissions` | Filters request permission values down to the supported booking permissions. |
| `PATCH` | Validates actor access, saves the optional `includedKm` free-km override on the membership (a whole number 0–100; `null`/`""` clears it so the price list decides; left out = unchanged; anything else → 400 `INVALID_INCLUDED_KM`, see `resolveIncludedKm` in `lib/booking/pricing/distanceCharges.ts`), updates the linked user profile, refreshes membership permissions, saves the optional profile address together with the other profile fields, replaces or clears the optional sidebar logo and username display color, and removes the previous managed logo from local disk or S3 when it changes — but only once no other user and no pending invite still references that logo (logos can be shared via the "Previously used pictures" picker, see `user-logos-route.md`). |
