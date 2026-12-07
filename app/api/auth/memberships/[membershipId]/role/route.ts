import { NextResponse } from "next/server";
import { AuthEventType } from "@prisma/client";
import {
  getAuthenticatedSession,
  revokeAllUserSessions,
} from "@/lib/auth/session";
import { getActiveMembership } from "@/lib/auth/membership";
import { isUserManagementAdmin } from "@/lib/users/access";
import { logAuthEvent } from "@/lib/auth/authEvent";
import { prisma } from "@/lib/db";
import { grantOwnerFullAccess } from "@/lib/users/ownerAccess";
import { syncArchiveRoleAssignment } from "@/lib/docArchive/roleSync";

const ALLOWED_ROLES = new Set(["OWNER", "ADMIN", "USER"]);

export async function POST(
  req: Request,
  context: { params: Promise<{ membershipId: string }> }
) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json(
      { ok: false, reason: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const { membershipId } = await context.params;

  const targetMembershipId =
    typeof membershipId === "string" ? membershipId.trim() : "";

  if (!targetMembershipId) {
    return NextResponse.json(
      { ok: false, reason: "MEMBERSHIP_NOT_FOUND" },
      { status: 404 }
    );
  }

  const targetMembership = await prisma.membership.findUnique({
    where: {
      id: targetMembershipId,
    },
    select: {
      id: true,
      userId: true,
      companyId: true,
      role: true,
      status: true,
    },
  });

  if (!targetMembership || targetMembership.status !== "ACTIVE") {
    return NextResponse.json(
      { ok: false, reason: "MEMBERSHIP_NOT_FOUND" },
      { status: 404 }
    );
  }

  const actorMembership = await getActiveMembership({
    userId: session.userId,
    companyId: targetMembership.companyId,
  });

  if (!actorMembership || !isUserManagementAdmin(actorMembership)) {
    return NextResponse.json(
      { ok: false, reason: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);

  const nextRole = typeof body?.role === "string" ? body.role.trim() : "";

  if (!ALLOWED_ROLES.has(nextRole)) {
    return NextResponse.json(
      { ok: false, reason: "INVALID_ROLE" },
      { status: 400 }
    );
  }

  // Only an Owner can grant company role Admin/Owner or touch a
  // non-USER-role member — a non-owner USER_MANAGEMENT/Admin can only ever
  // manage plain USER-role members and can never promote them off USER.
  if (actorMembership.role !== "OWNER") {
    if (targetMembership.role !== "USER" || nextRole !== "USER") {
      return NextResponse.json(
        { ok: false, reason: "FORBIDDEN" },
        { status: 403 }
      );
    }
  }

  if (targetMembership.role === "OWNER" && nextRole !== "OWNER") {
    const activeOwnerCount = await prisma.membership.count({
      where: {
        companyId: targetMembership.companyId,
        role: "OWNER",
        status: "ACTIVE",
      },
    });

    if (activeOwnerCount <= 1) {
      return NextResponse.json(
        { ok: false, reason: "CANNOT_CHANGE_LAST_OWNER" },
        { status: 400 }
      );
    }
  }

  // A new owner gets every app and section, in the same transaction as the
  // role (lib/users/ownerAccess.ts). Leaving the owner role keeps the rows;
  // an owner can then narrow them in Edit user.
  const becomesOwner = nextRole === "OWNER";
  await prisma.$transaction(async (tx) => {
    await tx.membership.updateMany({
      where: {
        id: targetMembership.id,
        status: "ACTIVE",
      },
      data: {
        role: nextRole,
      },
    });

    if (becomesOwner) {
      await grantOwnerFullAccess(tx, targetMembership.id);
    }
  });

  if (becomesOwner) {
    await syncArchiveRoleAssignment(targetMembership.companyId, targetMembership.companyId, targetMembership.userId);
  }

  await revokeAllUserSessions(targetMembership.userId);

  await logAuthEvent({
    type: AuthEventType.MEMBERSHIP_ROLE_CHANGED,
    userId: targetMembership.userId,
    companyId: targetMembership.companyId,
    meta: {
      membershipId: targetMembership.id,
      previousRole: targetMembership.role,
      newRole: nextRole,
      actorUserId: session.userId,
    },
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}