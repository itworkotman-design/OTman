import { NextResponse } from "next/server";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import { resetRestoredEntity } from "@/lib/docArchive/resetArchiveEntity";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ folderId: string }> },
) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const { folderId } = await params;
  const ctx = buildArchiveContext(result.session, result.membership);
  const restoreResult = await archive.restoreFolder(ctx, folderId);

  if (!restoreResult.ok) {
    return NextResponse.json(
      { ok: false, reason: restoreResult.error.category, message: restoreResult.error.message },
      { status: archiveErrorStatus(restoreResult.error.category) },
    );
  }

  // Comes back like a brand-new one: sharing, owner, status, dates, tags,
  // reminders, pins and shortcuts reset (see resetArchiveEntity.ts).
  const resetFailures = await resetRestoredEntity(ctx, result.membership.role, "folder", folderId);

  return NextResponse.json({ ok: true, folder: restoreResult.value, resetFailures });
}
