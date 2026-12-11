// Which dashboard app a page belongs to, for the "[activity] ... OPEN app <name>" log line (activityLog.ts). Grouped
// like the sidebar (app/_components/Dahsboard/Sidebar.tsx): every order list, Create order, prices and Settings sit
// under the "Booking app" header. Pure, so the browser (AppActivityLogger) and the server route share it.

export const ACTIVITY_APPS = ["dashboard", "users", "booking", "website", "archive", "accounting"] as const;

export type ActivityApp = (typeof ACTIVITY_APPS)[number];

// Accounting isn't here: it is its own app, reached through /api/integrations/accounting/sso, which logs it.
const APP_PREFIXES: [string, ActivityApp][] = [
  ["/dashboard/users", "users"],
  ["/dashboard/booking", "booking"],
  ["/dashboard/website-orders", "booking"],
  ["/dashboard/scheduler-orders", "booking"],
  ["/dashboard/settings", "booking"],
  ["/booking", "booking"],
  ["/dashboard/website", "website"],
  ["/dashboard/editor", "website"],
  ["/dashboard/archive", "archive"],
];

export function activityAppForPath(pathname: string): ActivityApp | null {
  if (pathname === "/dashboard") return "dashboard";
  for (const [prefix, app] of APP_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return app;
  }
  return null;
}

export function isActivityApp(value: unknown): value is ActivityApp {
  return typeof value === "string" && (ACTIVITY_APPS as readonly string[]).includes(value);
}
