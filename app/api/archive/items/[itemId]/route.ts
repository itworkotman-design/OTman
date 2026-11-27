import { NextResponse } from "next/server";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import { countEntityReminders } from "@/lib/docArchive/reminders";
import { clearDeletedEntity } from "@/lib/docArchive/resetArchiveEntity";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const result = await requireArchiveMembership(req);
  if ("error" in result) return result.error;

  const { itemId } = await params;
  const ctx = buildArchiveContext(result.session, result.membership);
  const readResult = await archive.readItem(ctx, itemId);

  if (!readResult.ok) {
    return NextResponse.json(
      { ok: false, reason: readResult.error.category, message: readResult.error.message },
      { status: archiveErrorStatus(readResult.error.category) },
    );
  }

  // For the Reminders tab's status dot; the list itself is /reminders.
  const reminderCount = await countEntityReminders(ctx.companyId, "item", itemId);

  return NextResponse.json({
    ok: true,
    item: {
      ...readResult.value,
      reminderCount,
    },
  });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const { itemId } = await params;
  const ctx = buildArchiveContext(result.session, result.membership);
  const deleteResult = await archive.softDeleteItem(ctx, itemId);

  if (!deleteResult.ok) {
    return NextResponse.json(
      { ok: false, reason: deleteResult.error.category, message: deleteResult.error.message },
      { status: archiveErrorStatus(deleteResult.error.category) },
    );
  }

  // Reminders, pins and shortcuts to it go with it (see resetArchiveEntity.ts).
  await clearDeletedEntity(ctx, "item", itemId);

  return NextResponse.json({ ok: true, item: deleteResult.value });
}
