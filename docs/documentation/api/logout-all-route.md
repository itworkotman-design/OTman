# `app/api/auth/logout-all/route.ts`

## Purpose
`POST`: logs the person out on every device.

## Functions
### `POST(req)`
Always answers `{ ok: true }` and clears the session cookie. With a live session it also revokes all of the user's sessions (`revokeAllUserSessions`), records an `AuthEvent` `LOGOUT`, and writes `LOGOUT all devices` to the service log's `[activity]` trail (`lib/activity-log.md`).
