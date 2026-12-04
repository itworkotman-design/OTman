// Who changed what, in the service log (Render → OTman service → Logs; search "[activity]"). The database log can't
// show this: the app reaches Postgres as one shared DB user for everyone. Called by getAuthenticatedSession, so every
// logged-in API call that changes something writes one line; reads and polling (GET) are left out.

type Who = { email: string; activeCompanySlug: string | null };

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// POSTs that only read: the dashboard heartbeat polls this on a timer and changes nothing.
const SKIPPED_PATHS = new Set(["/api/auth/heartbeat"]);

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
  return `[activity] user=${who.email} company=${who.activeCompanySlug ?? "-"} ${verb} ${path}`;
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
