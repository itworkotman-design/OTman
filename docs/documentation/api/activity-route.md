# `app/api/auth/activity/route.ts`

## Purpose
The dashboard reports here when the person moves to another app, so the service log's `[activity]` trail shows it (`lib/activity-log.md`).

## Functions
### `POST(req)`
Body: `{ app }`, one of the names in `lib/auth/activityApp.ts`. Needs a session (else `401 UNAUTHORIZED`); an unknown app is `400 UNKNOWN_APP` and nothing is logged. Writes `[activity] user=… company=… OPEN app <app>` and returns `{ ok: true }`. The generic `POST /api/auth/activity` line is skipped, so each switch is one line.
