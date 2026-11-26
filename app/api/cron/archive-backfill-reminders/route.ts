import { NextResponse } from "next/server";
import { backfillLegacyReminders } from "@/lib/docArchive/reminders";

// One-time (idempotent, safe to re-run) migration to multiple reminders per
// folder/item: turns old one-time due dates and expiry dates (which live in
// the archive DB, so the SQL migration couldn't move them) into once
// reminders, and clears expiresAt — see backfillLegacyReminders. Run it right
// after `prisma migrate deploy` for 20261126120000_archive_multiple_reminders.
// Same CRON_SECRET Bearer-auth convention as the other backfill routes.
//
// Defaults to a DRY RUN — pass `?apply=1` (or JSON body `{"apply":true}`)
// to actually write. Review the dry-run response first.
export async function POST(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const secret = header.replace(/^Bearer\s+/i, "").trim();
  const expected = process.env.CRON_SECRET;

  if (!expected || secret !== expected) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  const url = new URL(req.url);
  const body = await req.json().catch(() => null);
  const apply = url.searchParams.get("apply") === "1" || body?.apply === true;

  const summary = await backfillLegacyReminders({ apply });

  return NextResponse.json({ ok: true, ...summary });
}
