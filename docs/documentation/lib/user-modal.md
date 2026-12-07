# User Modal Helpers

## Source

- `lib/users/userModal.ts`

## Responsibility

Defines the user-modal prop and form shape plus the small helper functions that build, derive, and update modal state for both direct-password and invite-based user creation, including the optional `warehouseEmail` field.

## Functions

| Function | Description |
| --- | --- |
| `buildInitialForm` | Creates the modal form state from the provided initial values, including the optional warehouse email, address field, sidebar appearance fields, default direct-create mode, and empty password fields. App access has one row per module in `ALL_MODULES` order: a module the user has no saved row for (added later, e.g. Accounting) is filled in as off (`completeAppAccess`), so it shows in the Access tab and saving passes the every-module check. |
| `getPermissions` | Derives whether the actor can edit the current target and whether active-state controls should be shown. |
| `getSaveButtonLabel` | Returns the modal primary-button label for direct create, invite create, and edit modes. |
| `makeFieldUpdater` | Builds text-field change handlers for the shared modal form state, including password fields. |
| `makeSelectUpdater` | Builds select change handlers for role, price list, and create-mode setup fields. |
| `getAccessTypeFromPermissions` | Maps granular booking permissions into the simplified access dropdown value. |
| `getPermissionsFromAccessType` | Expands the simplified access dropdown value back into concrete permission flags. |

## Booking-dependent dashboard sections

`applyAppAccessChange` (behind `updateAppAccessModule`) and `applyRoleChange` switch off dashboard sections the person can no longer have: Conversations goes off when Booking is disabled or the role becomes User, and stays off when Booking is enabled again. `isFormDashboardSectionAvailable` decides whether a section's switch is shown at all.

## Owners

`buildInitialForm`, `applyRoleChange` and `applyAppAccessChange` always give an owner the full set (`withOwnerAccess`, `lib/users/ownerAccess.ts`), so switching a role to Owner turns everything on.

## Booking options per role

`hasBookingStoreOptions(role)` is true only for a plain User, who is a store in Booking: Subcontractor/Order creator level, assigned price lists and included km. Owners and admins always book on every price list, so the modal shows none of those options for them.
