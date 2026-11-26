import { NextResponse } from "next/server";
import { generateAndReconcileArchiveReminderOccurrences } from "@/lib/docArchive/reminders";

// Same CRON_SECRET Bearer-auth pattern as the other cron routes. Kept at this
// URL for existing schedules: it used to roll each entity's single dueAt
// forward; with multiple reminders per entity that's part of the one
// reminder pass (occurrences + dueAt sync), same as
// archive-reminder-occurrences.
export async function POST(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const secret = header.replace(/^Bearer\s+/i, "").trim();
  const expected = process.env.CRON_SECRET;

  if (!expected || secret !== expected) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  await generateAndReconcileArchiveReminderOccurrences();

  return NextResponse.json({ ok: true });
}
