# Owner Access

## Source

- `lib/users/ownerAccess.ts`

## Responsibility

A company `OWNER` always has every app at Admin level (Accounting included) and every Dashboard and Accounting section on; nothing can be switched off for an owner. Stored as real rows because many places (e.g. the archive role sync) read `MembershipAppAccess` directly, and enforced on every write path: the app-access route, the role-change route (promotion to Owner), user creation and invite acceptance. `canViewDashboardSection` also returns true for owners. Existing owners were brought in line by the `20261207130000_owners_full_access` migration.

## Functions and constants

| Name | Description |
| --- | --- |
| `OWNER_APP_ACCESS` | Every module, enabled, `ADMIN`. |
| `OWNER_DASHBOARD_SECTIONS` / `OWNER_ACCOUNTING_SECTIONS` | Every section, enabled. |
| `grantOwnerFullAccess(tx, membershipId)` | Upserts all of the above plus the derived legacy permissions. Call inside the transaction that makes someone an owner, then `syncArchiveRoleAssignment`. |
