# `app/api/auth/logout/route.ts`

## Purpose
`POST` from the sidebar's Log out button: ends this session.

## Functions
### `POST(req)`
Always answers `{ ok: true }` and clears the session cookie. With a live session it also revokes that session, records an `AuthEvent` `LOGOUT`, and writes `LOGOUT` to the service log's `[activity]` trail (`lib/activity-log.md`).
