# Invite Accept Helper

## Source

- `lib/auth/inviteAccept.ts`

## Responsibility

Accepts invite tokens, creates or updates the target user, creates the company membership, and starts the new session.

## Functions

| Function | Description |
| --- | --- |
| `preferInviteValue` | Prefers a non-empty invite seed value over the existing stored user value. |
| `acceptInvite` | Validates the invite token, creates or updates the user profile, copies the optional address and sidebar appearance fields from the invite when present, creates the membership, accepts the invite, starts the session, and logs `INVITE_ACCEPTED`. |

## Owners

An `OWNER` invite gets `grantOwnerFullAccess` in the accept transaction, overriding the access stored on the invite (`lib/users/ownerAccess.ts`).

## Dashboard and Accounting sections

On accept, the section switches stored on the invite become `MembershipDashboardSection` and `MembershipAccountingSection` rows, so a section switched off in the invite stays off. An invite sent before sections were stored (both columns null) gets the defaults: Booking-dependent sections off without Booking, everything else on. An owner invite still ends with everything on (`grantOwnerFullAccess`).

## Price lists

Every list in the invite's `priceListIds` becomes a `MembershipPriceList` row. An invite sent before that column existed falls back to its single `priceListId`.
