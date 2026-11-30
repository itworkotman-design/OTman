import { NextResponse } from "next/server";
import type {
  ArchiveContextInput,
  ArchiveHostAdapterErrorCategory,
  ArchivePermissionAction,
  ArchivePermissionEffect,
  ArchivePermissionSubjectType,
} from "@customprojects/custom-archive";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import { listEffectiveFolderAccess, listEffectiveItemAccess } from "@/lib/docArchive/folderAccessList";
import { getArchiveFolderDefaultRoleIds, getArchiveTenantRoleIds } from "@/lib/docArchive/tenantRoles";
import { shareWithGroup } from "@/lib/docArchive/groupShareExpansion";
import { shareRuleActions } from "@/lib/docArchive/shareActions";
import { collapseGroupLevelRules, getGroupLevelRoleIds, getGroupLevelRoleMap } from "@/lib/docArchive/groupLevelRoles";
import { enforceSharingChange } from "@/lib/docArchive/sharingGuardRoute";
import {
  isAdminDefaultFrozen,
  removeDefaultAdminAccess,
  restoreBlockedAccess,
  type ArchiveTarget,
} from "@/lib/docArchive/adminDefaultAccess";

// Shared GET/POST/DELETE for /api/archive/folders/[folderId]/permissions and
// /api/archive/items/[itemId]/permissions — identical apart from the target
// type. Rules of the model:
//   - Admins have live default access (adminDefaultAccess.ts); removing one
//     freezes the target's Admin list.
//   - Groups are shared live via their hidden Admin/Viewer halves
//     (groupLevelRoles.ts), shown to the UI as one group subject.
//   - Only the owner may affect Admins (sharingGuard.ts).

type TargetType = "folder" | "item";

const VALID_ACTIONS: ArchivePermissionAction[] = [
  "view",
  "create",
  "upload",
  "edit",
  "delete",
  "restore",
  "move",
  "manage_metadata",
  "manage_status",
  "manage_permissions",
];

function parseActions(body: unknown): ArchivePermissionAction[] | null {
  const raw = (body as { actions?: unknown } | null)?.actions;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  if (!raw.every((a): a is ArchivePermissionAction => VALID_ACTIONS.includes(a))) return null;
  return raw;
}

function parseSubjectType(body: unknown): ArchivePermissionSubjectType {
  return (body as { subjectType?: unknown } | null)?.subjectType === "role" ? "role" : "user";
}

function errorResponse(category: ArchiveHostAdapterErrorCategory, message: string) {
  return NextResponse.json({ ok: false, reason: category, message }, { status: archiveErrorStatus(category) });
}

async function readTarget(ctx: ArchiveContextInput, targetType: TargetType, targetId: string): Promise<ArchiveTarget> {
  const result = targetType === "folder" ? await archive.readFolder(ctx, targetId) : await archive.readItem(ctx, targetId);
  return { targetType, targetId, ownerUserId: result.ok ? result.value.ownerUserId : null };
}

export async function handleGetPermissions(req: Request, targetType: TargetType, targetId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;
  const ctx = buildArchiveContext(result.session, result.membership);

  const listResult = await archive.listPermissionRules(ctx, { targetType, targetId });
  if (!listResult.ok) return errorResponse(listResult.error.category, listResult.error.message);

  const target = await readTarget(ctx, targetType, targetId);
  const [effectiveAccess, systemRoleIds, folderDefaultRoleIds, groupLevelRoles, adminDefaultFrozen] = await Promise.all([
    target.ownerUserId
      ? targetType === "folder"
        ? listEffectiveFolderAccess(ctx.companyId, ctx.tenantId, targetId, target.ownerUserId)
        : listEffectiveItemAccess(ctx.companyId, ctx.tenantId, targetId, target.ownerUserId)
      : Promise.resolve([]),
    getArchiveTenantRoleIds(ctx.companyId),
    getArchiveFolderDefaultRoleIds(ctx.companyId),
    getGroupLevelRoleMap(ctx.companyId),
    isAdminDefaultFrozen(ctx, target),
  ]);

  // The company Admin/Viewer roles and the old per-folder default roles
  // aren't user-manageable groups — they're surfaced via effectiveAccess
  // ("admin-role"/"viewer-role") instead. A group's two hidden halves are
  // folded back into one group subject.
  const visible = listResult.value.filter(
    (rule) =>
      !(
        rule.subjectType === "role" &&
        ((systemRoleIds && (rule.subjectId === systemRoleIds.adminRoleId || rule.subjectId === systemRoleIds.viewerRoleId)) ||
          folderDefaultRoleIds.has(rule.subjectId))
      ),
  );
  const rules = collapseGroupLevelRules(visible, groupLevelRoles);
  const access = effectiveAccess.map((entry) =>
    entry.groupRoleId && groupLevelRoles.has(entry.groupRoleId)
      ? { ...entry, groupRoleId: groupLevelRoles.get(entry.groupRoleId)!.groupRoleId }
      : entry,
  );

  return NextResponse.json({ ok: true, rules, effectiveAccess: access, adminDefaultFrozen });
}

export async function handlePostPermission(req: Request, targetType: TargetType, targetId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const body = await req.json().catch(() => null);
  const subjectId = typeof body?.subjectId === "string" ? body.subjectId.trim() : "";
  const subjectType = parseSubjectType(body);
  const explicitActions = parseActions(body);
  if (!subjectId) return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });

  const ctx = buildArchiveContext(result.session, result.membership);
  const target = await readTarget(ctx, targetType, targetId);
  const isOwner = target.ownerUserId !== null && ctx.userId === target.ownerUserId;

  try {
    // Remove someone's default (Admin) access: freezes the target's Admin
    // list the first time, otherwise just blocks them.
    if (body?.removeDefaultAccess === true) {
      if (subjectType !== "user") return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });
      const guard = await enforceSharingChange(ctx, target.ownerUserId, "user", subjectId);
      if ("response" in guard) return guard.response;
      const plan = await removeDefaultAdminAccess(ctx, target, subjectId);
      return NextResponse.json({ ok: true, froze: plan.mode === "freeze" });
    }

    // Share with a group (live). A non-owner's share only covers the
    // group's Viewers — only the owner may affect Admins.
    if (subjectType === "role" && !explicitActions) {
      const shared = await shareWithGroup(ctx, subjectId, targetType, targetId, { skipAdmins: !isOwner });
      return NextResponse.json({ ok: true, ...shared });
    }

    const guard = await enforceSharingChange(ctx, target.ownerUserId, subjectType, subjectId);
    if ("response" in guard) return guard.response;

    // An explicit action change on a group (API only — the UI never sends
    // one) applies to its Admin half when it's a live group; legacy role
    // rules as-is.
    let ruleSubjectId = subjectId;
    if (subjectType === "role") {
      const halves = await getGroupLevelRoleIds(subjectId);
      if (halves) ruleSubjectId = halves.adminRoleId;
    }

    // Deny is only ever valid for an individual user.
    const effect: ArchivePermissionEffect = subjectType === "user" && body?.effect === "deny" ? "deny" : "allow";
    // Allow: by Archive level only — an Admin always gets the full default
    // bundle (which also puts them on a frozen target's fixed Admin list), a
    // Viewer view-only. Deny: every action (see shareActions.ts).
    const actions = shareRuleActions({ effect, explicitActions, level: guard.level ?? "VIEWER" });

    for (const action of actions) {
      const setResult = await archive.setPermissionRule(ctx, { targetType, targetId, subjectType, subjectId: ruleSubjectId, action, effect });
      if (!setResult.ok) return errorResponse(setResult.error.category, setResult.error.message);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, reason: "SHARE_FAILED", message: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

export async function handleDeletePermission(req: Request, targetType: TargetType, targetId: string) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const body = await req.json().catch(() => null);
  const subjectId = typeof body?.subjectId === "string" ? body.subjectId.trim() : "";
  const subjectType = parseSubjectType(body);
  const actions = parseActions(body);
  if (!subjectId || !actions) return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });

  const ctx = buildArchiveContext(result.session, result.membership);
  const target = await readTarget(ctx, targetType, targetId);

  const guard = await enforceSharingChange(ctx, target.ownerUserId, subjectType, subjectId);
  if ("response" in guard) return guard.response;

  try {
    // "Restore access" on a blocked person: lift the block, and on a frozen
    // target put an Admin back on the fixed list.
    if (body?.restore === true && subjectType === "user") {
      await restoreBlockedAccess(ctx, target, subjectId, actions);
      return NextResponse.json({ ok: true });
    }

    // Removing a group removes every rule for it here — its live halves and
    // any legacy whole-group rule — whatever `actions` the client sent.
    if (subjectType === "role") {
      const halves = await getGroupLevelRoleIds(subjectId);
      const groupSubjectIds = new Set([subjectId, ...(halves ? [halves.adminRoleId, halves.viewerRoleId] : [])]);
      const listResult = await archive.listPermissionRules(ctx, { targetType, targetId });
      if (!listResult.ok) return errorResponse(listResult.error.category, listResult.error.message);

      for (const rule of listResult.value) {
        if (rule.subjectType !== "role" || !groupSubjectIds.has(rule.subjectId)) continue;
        const revokeResult = await archive.revokePermissionRule(ctx, { targetType, targetId, subjectType: "role", subjectId: rule.subjectId, action: rule.action });
        if (!revokeResult.ok) return errorResponse(revokeResult.error.category, revokeResult.error.message);
      }
      return NextResponse.json({ ok: true });
    }

    for (const action of actions) {
      const revokeResult = await archive.revokePermissionRule(ctx, { targetType, targetId, subjectType, subjectId, action });
      if (!revokeResult.ok) return errorResponse(revokeResult.error.category, revokeResult.error.message);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, reason: "REVOKE_FAILED", message: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
