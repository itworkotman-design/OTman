# Invite Create Helper

## Source

- `lib/auth/inviteCreate.ts`

## Responsibility

Creates a pending invite record, stores its seeded profile values, sends the invite email, and logs the auth event.

## Functions

| Function | Description |
| --- | --- |
| `normalizeOptionalString` | Trims optional invite seed fields down to a stored value or `null`. |
| `normalizePermissions` | Filters and deduplicates supported invite permission flags while enforcing dependencies. |
| `createInvite` | Validates actor access, revokes prior pending invites for the same email, creates a new invite, saves the optional address and sidebar appearance fields with the rest of the seeded profile data, delivers the invite, and logs `INVITE_SENT`. |

## Dashboard and Accounting sections

`dashboardSections` and `accountingSections` are optional, but a submitted set must be complete or the invite is refused (`INVALID_INPUT`). They are stored on the invite as JSON and follow the same rules as direct create (`lib/auth/userCreate.ts`): only an Owner's choices are kept, and Booking-dependent sections (Conversations) are switched off when Booking is off. Without an Owner's choice, the invite stores only those forced-off sections and no accounting sections.

## Price lists

`priceListIds` stores every list chosen in the modal (all must exist, or `INVALID_INPUT`). The old single `priceListId` parameter is still accepted. The invite's `priceListId` column keeps the first list.
