import { NextResponse } from "next/server";
import { runArchiveLiveAdminDefaultMigration } from "@/lib/docArchive/runArchiveLiveAdminDefaultMigration";

// One-time (idempotent, safe to re-run) migration of existing folders from
// the per-folder snapshot Admin default to the live company Admin role —
// see lib/docArchive/runArchiveLiveAdminDefaultMigration.ts. Same
// CRON_SECRET Bearer-auth convention as the other archive backfill routes.
//
// Defaults to a DRY RUN — pass `?apply=1` (or JSON body `{"apply":true}`)
// to actually write. Review the dry-run counts first; this touches
// production permission data.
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

  const summary = await runArchiveLiveAdminDefaultMigration(apply);
  return NextResponse.json({ ok: true, ...summary });
}
