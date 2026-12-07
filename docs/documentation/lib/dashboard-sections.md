# Dashboard Sections

## Source

- `lib/users/dashboardSections.ts`

## Responsibility

The per-person Dashboard Home section switches (`MembershipDashboardSection`; a missing row means on): the full list, labels, input parsing, and which sections depend on other access.

## Functions and constants

| Name | Description |
| --- | --- |
| `ALL_DASHBOARD_SECTIONS` / `DASHBOARD_SECTION_LABELS` | Every section, including `CONVERSATIONS` ("Conversations"). |
| `SECTIONS_REQUIRING_BOOKING_ADMIN` | Booking overview / Quick tasks also need Booking at Admin level to be seen (`canViewDashboardSection`). |
| `SECTIONS_REQUIRING_BOOKING` | `CONVERSATIONS`: can't be on without the Booking app. |
| `isDashboardSectionAvailable` | Whether a section can be on at all: Conversations needs Booking enabled and an Owner/Admin role (only they answer customers in the Alert Center); other sections always. Also used by `canViewDashboardSection`. |
| `turnOffUnavailableSections` | Switches off submitted sections that aren't available (app-access route, user create, Edit user form). |
| `sectionsForcedOffWithoutBooking` | Rows to write when Booking is off but no section set was submitted (e.g. a non-owner user admin disabled Booking), so Conversations stays off when Booking returns. |
| `normalizeDashboardSectionsInput` | Parses the full submitted set; a partial set is rejected. |

Owners see every section regardless of rows (`canViewDashboardSection`, `lib/users/ownerAccess.ts`).
