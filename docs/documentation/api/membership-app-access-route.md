# Membership App Access Route

## Source

- `app/api/auth/memberships/[membershipId]/app-access/route.ts`

## Responsibility

Saves a member's app access matrix (`MembershipAppAccess`), and for an Owner actor also their Dashboard and Accounting sections, from the Edit user modal. Legacy permissions are derived from the matrix, and the archive role is re-synced afterwards.

## Functions

| Function | Description |
| --- | --- |
| `PATCH` | Requires user-management admin rights (`isUserManagementAdmin`). A non-owner can only edit `USER` members, never grant Admin on other modules or touch `USER_MANAGEMENT`/`ACCOUNTING`. An `OWNER` target always gets the full set (`grantOwnerFullAccess`), whatever was submitted. Otherwise blocks removing the last user-management admin, switches off Booking-dependent dashboard sections (Conversations) when Booking is off, and writes the rows. |
