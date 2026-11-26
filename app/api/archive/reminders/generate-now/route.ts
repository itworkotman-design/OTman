import { NextResponse } from "next/server";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { generateAndReconcileArchiveReminderOccurrences } from "@/lib/docArchive/reminders";

// Session-authenticated mirror of the archive-reminders cron, scoped to the
// caller's own company.
export async function POST(req: Request) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  await generateAndReconcileArchiveReminderOccurrences({ companyId: result.membership.companyId });

  return NextResponse.json({ ok: true });
}
