import { NextResponse } from "next/server";

import { isActivityApp } from "@/lib/auth/activityApp";
import { logActivityEvent } from "@/lib/auth/activityLog";
import { getAuthenticatedSession } from "@/lib/auth/session";

/**
 * The dashboard reports here when the person moves to another app (AppActivityLogger), so the service log's
 * [activity] trail shows it: "OPEN app archive". Only known app names are written, never text from the request.
 */
export async function POST(req: Request) {
  const session = await getAuthenticatedSession(req);
  if (!session) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const app: unknown = body?.app;
  if (!isActivityApp(app)) {
    return NextResponse.json({ ok: false, reason: "UNKNOWN_APP" }, { status: 400 });
  }

  logActivityEvent({ email: session.email, activeCompanySlug: session.activeCompanySlug }, `OPEN app ${app}`);
  return NextResponse.json({ ok: true });
}
