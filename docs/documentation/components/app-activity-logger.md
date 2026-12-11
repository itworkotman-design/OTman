# AppActivityLogger

Source: `app/_components/Users/AppActivityLogger.tsx`

Client component in the `(User)` layout, next to `SessionHeartbeat`. Watches the path and, when it lands in a different app than the last one (`activityAppForPath`, `lib/activity-app.md`), sends `POST /api/auth/activity` with the app name. Moving between pages of one app sends nothing. The last app is kept in a ref, so a page load (after login, a reload, a bookmark) reports its app once. Errors are ignored: logging never gets in the way of the page.
