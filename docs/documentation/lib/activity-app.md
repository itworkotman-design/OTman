# Activity app

Source: `lib/auth/activityApp.ts`

Which dashboard app a page belongs to, for the `[activity] ... OPEN app <name>` line (`activity-log.md`). Grouped like the sidebar: every order list, Create order, prices and Settings are `booking`. Pure, so the browser (`AppActivityLogger`) and `POST /api/auth/activity` share it.

- `ACTIVITY_APPS` / `ActivityApp`: `dashboard`, `users`, `booking`, `website`, `archive`, `accounting`.
- `activityAppForPath(pathname)`: the app for a dashboard path (`/dashboard` → `dashboard`, `/dashboard/archive/53` → `archive`, `/booking` → `booking`, ...), or `null` for anything else. Matches whole path segments, so `/dashboard/website-orders` is `booking`, not `website`. Never returns `accounting`: that app lives elsewhere and is logged by the SSO route.
- `isActivityApp(value)`: whether a value is one of the app names. The route only writes names that pass this, never text from the request.
