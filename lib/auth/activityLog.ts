// Who changed what, in the service log (Render → OTman service → Logs; search "[activity]"). The database log can't
// show this: the app reaches Postgres as one shared DB user for everyone. Called by getAuthenticatedSession, so every
// logged-in API call that changes something writes one line; reads and polling (GET) are left out. A few reads are
// worth a line of their own and call logActivityEvent: logging in (login.ts) and out (the logout routes), opening an
// order (GET /api/orders/[id]) and switching app (POST /api/auth/activity, the accounting SSO route).

type Who = { email: string; activeCompanySlug: string | null };

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// POSTs with no generic line: the dashboard heartbeat polls on a timer and changes nothing; the app-switch report and
// the logout routes write their own, clearer line ("OPEN app archive", "LOGOUT").
const SKIPPED_PATHS = new Set(["/api/auth/heartbeat", "/api/auth/activity", "/api/auth/logout", "/api/auth/logout-all"]);

/** A log line for something the person did, e.g. "LOGIN" or "OPEN order #20001". */
export function activityEventLine(who: Who, event: string): string {
  return `[activity] user=${who.email} company=${who.activeCompanySlug ?? "-"} ${event}`;
}

export function logActivityEvent(who: Who, event: string): void {
  console.info(activityEventLine(who, event));
}

/** The log line for a request, or null for a read. Path only: a query string can hold tokens or customer details. */
export function activityLine(method: string, url: string, who: Who): string | null {
  const verb = method.toUpperCase();
  if (READ_METHODS.has(verb)) return null;
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split("?")[0];
  }
  if (SKIPPED_PATHS.has(path)) return null;
  return activityEventLine(who, `${verb} ${path}`);
}

// A route can look the session up more than once (e.g. through a helper): one line per request.
const logged = new WeakSet<Request>();

export function logActivity(req: Request, who: Who): void {
  if (logged.has(req)) return;
  const line = activityLine(req.method, req.url, who);
  if (!line) return;
  logged.add(req);
  console.info(line);
}
