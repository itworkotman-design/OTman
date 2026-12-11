# Activity log

Source: `lib/auth/activityLog.ts`

Writes one line to the service log (Render → OTman service → Logs) each time a logged-in person changes something. Search for `[activity]` to find them. The database log can't show who did something, because the app connects to Postgres as one shared database user for everyone.

```
[activity] user=ola@otman.no company=otman PATCH /api/orders/abc/status
```

- `activityLine(method, url, who)`: builds the line, or returns `null` for reads (`GET`/`HEAD`/`OPTIONS`), since page loads and polling would drown the log. Also returns `null` for the session heartbeat (`POST /api/auth/heartbeat`), which is polling sent as a POST, and for `POST /api/auth/activity`, `/api/auth/logout` and `/api/auth/logout-all`, which write their own `OPEN app` / `LOGOUT` line. It logs the path only, never the query string, which can hold tokens or customer details.
- `logActivity(req, who)`: called by `getAuthenticatedSession` (`lib/auth/session.ts`), so every logged-in API route is covered without per-route code. Writes at most one line per request, even when a route looks the session up more than once.
- `activityEventLine(who, event)` / `logActivityEvent(who, event)`: a line for something the person did that isn't a change. Used for:

| Line ends with | Written by | When |
| --- | --- | --- |
| `LOGIN` | `loginWithIdentifierPassword` (`lib/auth/login.ts`) | A successful login. `company=-` when the person has several companies and picks one next (that pick shows as `POST /api/auth/tenant`). |
| `LOGOUT` | `POST /api/auth/logout` | The person logs out (sidebar). Nothing is written when nobody was logged in. |
| `LOGOUT all devices` | `POST /api/auth/logout-all` | The person logs out on every device. |
| `OPEN order #20001` | `GET /api/orders/[orderId]` | The order editor or the read-only order view opens an order. Falls back to the order id when there is no display number. |
| `OPEN app archive` | `POST /api/auth/activity` (`AppActivityLogger`) | The person moves to another app: `dashboard`, `users`, `booking`, `website` or `archive` (grouping in `lib/auth/activityApp.ts`). Also once per page load. |
| `OPEN app accounting` | `GET /api/integrations/accounting/sso` | The person is sent on to the accounting app. |

```
[activity] user=ola@otman.no company=otman LOGIN
[activity] user=ola@otman.no company=otman OPEN app booking
[activity] user=ola@otman.no company=otman OPEN order #20001
```

Not covered: requests without a dashboard session. These include cron jobs, webhooks and the customer "My order" login. Failed logins are only in `AuthEvent`. The change line is written when the request is checked, so it doesn't say whether the change succeeded.
