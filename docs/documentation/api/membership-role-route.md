# Membership Role Route

## Source

- `app/api/auth/memberships/[membershipId]/role/route.ts`

## Responsibility

Changes a member's company role (`OWNER`/`ADMIN`/`USER`). Only an Owner may promote anyone off `USER` or touch a non-`USER` member; the last active owner can't be demoted. Revokes the member's sessions and logs `MEMBERSHIP_ROLE_CHANGED`.

## Functions

| Function | Description |
| --- | --- |
| `POST` | Validates the actor and new role, then updates the role in a transaction. Promotion to `OWNER` also runs `grantOwnerFullAccess` in that transaction (every app and section on, `lib/users/ownerAccess.ts`) and re-syncs the archive role afterwards. Leaving the owner role keeps the access rows. |
