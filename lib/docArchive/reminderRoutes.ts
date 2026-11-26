import { NextResponse } from "next/server";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import {
  createEntityReminder,
  deleteEntityReminder,
  listEntityReminders,
  updateEntityReminder,
  type EntityKind,
} from "@/lib/docArchive/reminders";
import { validateReminderInput } from "@/lib/docArchive/reminderSchedule";

// Shared handlers behind /api/archive/{items,folders}/[id]/reminders and
// /api/archive/reminders/[reminderId]. Reminders are archive-admin only, and
// the entity must be readable by the caller (readItem/readFolder also
// scopes it to their company).

async function requireEntity(req: Request, kind: EntityKind, id: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return { error: result.error };
  const ctx = buildArchiveContext(result.session, result.membership);
  const read = kind === "item" ? await archive.readItem(ctx, id) : await archive.readFolder(ctx, id);
  if (!read.ok) {
    return {
      error: NextResponse.json(
        { ok: false, reason: read.error.category, message: read.error.message },
        { status: archiveErrorStatus(read.error.category) },
      ),
    };
  }
  return { ctx };
}

export async function handleListReminders(req: Request, kind: EntityKind, id: string) {
  const entity = await requireEntity(req, kind, id);
  if ("error" in entity) return entity.error;
  const reminders = await listEntityReminders(entity.ctx.companyId, kind, id);
  return NextResponse.json({ ok: true, reminders });
}

export async function handleCreateReminder(req: Request, kind: EntityKind, id: string) {
  const entity = await requireEntity(req, kind, id);
  if ("error" in entity) return entity.error;
  const input = validateReminderInput(await req.json().catch(() => null));
  if (!input.ok) return NextResponse.json({ ok: false, reason: input.reason }, { status: 400 });
  const reminderId = await createEntityReminder(entity.ctx, kind, id, input.value);
  return NextResponse.json({ ok: true, id: reminderId });
}

export async function handleUpdateReminder(req: Request, reminderId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;
  const input = validateReminderInput(await req.json().catch(() => null));
  if (!input.ok) return NextResponse.json({ ok: false, reason: input.reason }, { status: 400 });
  const updated = await updateEntityReminder(buildArchiveContext(result.session, result.membership), reminderId, input.value);
  if (!updated) return NextResponse.json({ ok: false, reason: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function handleDeleteReminder(req: Request, reminderId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;
  const deleted = await deleteEntityReminder(buildArchiveContext(result.session, result.membership), reminderId);
  if (!deleted) return NextResponse.json({ ok: false, reason: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
