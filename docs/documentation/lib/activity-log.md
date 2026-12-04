# Activity log

Source: `lib/auth/activityLog.ts`

Writes one line to the service log (Render → OTman service → Logs) each time a logged-in person changes something. Search for `[activity]` to find them. The database log can't show who did something, because the app connects to Postgres as one shared database user for everyone.

```
[activity] user=ola@otman.no company=otman PATCH /api/orders/abc/status
```

- `activityLine(method, url, who)`: builds the line, or returns `null` for reads (`GET`/`HEAD`/`OPTIONS`), since page loads and polling would drown the log. Also returns `null` for the session heartbeat (`POST /api/auth/heartbeat`), which is polling sent as a POST. It logs the path only, never the query string, which can hold tokens or customer details.
- `logActivity(req, who)`: called by `getAuthenticatedSession` (`lib/auth/session.ts`), so every logged-in API route is covered without per-route code. Writes at most one line per request, even when a route looks the session up more than once.

Not covered: requests without a dashboard session. These include cron jobs, webhooks, the customer "My order" login, and the login request itself (that one is recorded in `AuthEvent`). The line is written when the request is checked, so it doesn't say whether the change succeeded.
