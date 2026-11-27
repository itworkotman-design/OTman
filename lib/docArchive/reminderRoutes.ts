import { NextResponse } from "next/server";
import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext, ensureNamespaceManager } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import type { ActiveMembership } from "@/lib/auth/membership";
import { listUserFacingArchiveRoles } from "@/lib/docArchive/archiveGroups";
import { getActiveArchiveAdminUserIds } from "@/lib/docArchive/tenantRoles";
import {
  createEntityReminder,
  deleteEntityReminder,
  listEntityReminders,
  updateEntityReminder,
  type EntityKind,
} from "@/lib/docArchive/reminders";
import { validateReminderInput, type ReminderInput } from "@/lib/docArchive/reminderSchedule";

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
  return { ctx, role: result.membership.role };
}

// Recipients must be active archive admins of the company (viewers can't be
// put on a reminder) and existing user-created archive groups.
async function invalidRecipients(ctx: ArchiveContextInput, role: ActiveMembership["role"], input: ReminderInput) {
  if (input.recipientUserIds.length > 0) {
    const admins = new Set(await getActiveArchiveAdminUserIds(ctx.companyId));
    if (input.recipientUserIds.some((userId) => !admins.has(userId))) {
      return NextResponse.json({ ok: false, reason: "INVALID_RECIPIENT" }, { status: 400 });
    }
  }
  if (input.recipientRoleIds.length > 0) {
    await ensureNamespaceManager(ctx, role);
    const groups = await listUserFacingArchiveRoles(ctx);
    const groupIds = new Set(groups.ok ? groups.value.map((group) => group.id) : []);
    if (input.recipientRoleIds.some((roleId) => !groupIds.has(roleId))) {
      return NextResponse.json({ ok: false, reason: "INVALID_RECIPIENT" }, { status: 400 });
    }
  }
  return null;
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
  const invalid = await invalidRecipients(entity.ctx, entity.role, input.value);
  if (invalid) return invalid;
  const reminderId = await createEntityReminder(entity.ctx, kind, id, input.value);
  return NextResponse.json({ ok: true, id: reminderId });
}

export async function handleUpdateReminder(req: Request, reminderId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;
  const input = validateReminderInput(await req.json().catch(() => null));
  if (!input.ok) return NextResponse.json({ ok: false, reason: input.reason }, { status: 400 });
  const ctx = buildArchiveContext(result.session, result.membership);
  const invalid = await invalidRecipients(ctx, result.membership.role, input.value);
  if (invalid) return invalid;
  const updated = await updateEntityReminder(ctx, reminderId, input.value);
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
