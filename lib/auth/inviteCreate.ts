// lib/auth/inviteCreate.ts
import { AuthEventType, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getActiveMembership } from "@/lib/auth/membership";
import { logAuthEvent } from "@/lib/auth/authEvent";
import { generateInviteToken, hashInviteToken } from "@/lib/auth/inviteToken";
import { deliverInvite } from "@/lib/auth/inviteDelivery";
import {
  defaultAppAccessRows,
  normalizeAppAccessInput,
  derivePermissionsFromAppAccess,
  isAppAccessGrantAllowedForNonOwner,
} from "@/lib/users/appAccessDefaults";
import { isUserManagementAdmin } from "@/lib/users/access";
import {
  normalizeDashboardSectionsInput,
  sectionsForcedOffWithoutBooking,
  turnOffUnavailableSections,
} from "@/lib/users/dashboardSections";
import { normalizeAccountingSectionsInput } from "@/lib/users/accountingSections";

const INVITE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type AppPermission = "BOOKING_VIEW" | "BOOKING_CREATE" | "ARCHIVE_VIEW";

type CreateInviteResult =
  | { ok: true }
  | { ok: false; reason: "INVALID_INPUT" | "FORBIDDEN" };

const ALLOWED_ROLES = new Set<Role>(["OWNER", "ADMIN", "USER"]);

function normalizeOptionalString(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function normalizePermissions(
  value: AppPermission[] | undefined,
): AppPermission[] {
  const list = Array.isArray(value) ? value : [];

  const filtered: AppPermission[] = list.filter(
    (permission): permission is AppPermission =>
      permission === "BOOKING_VIEW" ||
      permission === "BOOKING_CREATE" ||
      permission === "ARCHIVE_VIEW",
  );

  const withDependencies: AppPermission[] = filtered.includes("BOOKING_CREATE")
    ? ["BOOKING_VIEW", ...filtered]
    : filtered;

  return Array.from(new Set(withDependencies)) as AppPermission[];
}

export async function createInvite(params: {
  actorUserId: string;
  companyId: string;
  email: string;
  role: string;
  username?: string | null;
  warehouseEmail?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
  description?: string | null;
  logoPath?: string | null;
  usernameDisplayColor?: string | null;
  priceListId?: string | null;
  priceListIds?: string[];
  permissions?: AppPermission[];
  appAccess?: unknown;
  dashboardSections?: unknown;
  accountingSections?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<CreateInviteResult> {
  const email = params.email.trim().toLowerCase();
  const nextRole = params.role.trim() as Role;
  const companyId = params.companyId.trim();

  const username = normalizeOptionalString(params.username);
  const warehouseEmail = normalizeOptionalString(params.warehouseEmail);
  const phoneNumber = normalizeOptionalString(params.phoneNumber);
  const address = normalizeOptionalString(params.address);
  const description = normalizeOptionalString(params.description);
  const logoPath = normalizeOptionalString(params.logoPath);
  const usernameDisplayColor = normalizeOptionalString(
    params.usernameDisplayColor,
  );
  // Every chosen list; the old single priceListId is still accepted.
  const priceListIds = Array.from(
    new Set(
      (Array.isArray(params.priceListIds) ? params.priceListIds : [params.priceListId])
        .map((id) => normalizeOptionalString(id))
        .filter((id): id is string => id !== null),
    ),
  );
  const priceListId = priceListIds[0] ?? null;

  const explicitAppAccess = normalizeAppAccessInput(params.appAccess);
  const permissions = explicitAppAccess
    ? derivePermissionsFromAppAccess(explicitAppAccess)
    : normalizePermissions(params.permissions);

  // Same rules as direct create (lib/auth/userCreate.ts): optional, but a
  // submitted set must be complete; only an Owner's choices are kept.
  const dashboardSections =
    params.dashboardSections === undefined ? null : normalizeDashboardSectionsInput(params.dashboardSections);
  const accountingSections =
    params.accountingSections === undefined ? null : normalizeAccountingSectionsInput(params.accountingSections);

  if (
    (params.dashboardSections !== undefined && !dashboardSections) ||
    (params.accountingSections !== undefined && !accountingSections)
  ) {
    return { ok: false, reason: "INVALID_INPUT" };
  }

  if (
    !params.actorUserId ||
    !companyId ||
    !email ||
    !ALLOWED_ROLES.has(nextRole)
  ) {
    return { ok: false, reason: "INVALID_INPUT" };
  }

  const actorMembership = await getActiveMembership({
    userId: params.actorUserId,
    companyId,
  });

  if (!actorMembership || !isUserManagementAdmin(actorMembership)) {
    return { ok: false, reason: "FORBIDDEN" };
  }

  // Only an Owner can invite another Owner or Admin, or grant Admin-level
  // access on any module besides Booking, or grant USER_MANAGEMENT at all —
  // a non-owner USER_MANAGEMENT/Admin can only ever invite plain USER-role
  // people with Viewer-level (or Booking) grants.
  const appAccessToWrite = explicitAppAccess ?? defaultAppAccessRows(nextRole, permissions);

  if (actorMembership.role !== "OWNER") {
    if (nextRole !== "USER" || !isAppAccessGrantAllowedForNonOwner(appAccessToWrite)) {
      return { ok: false, reason: "FORBIDDEN" };
    }
  }

  const actorIsOwner = actorMembership.role === "OWNER";
  const sectionContext = {
    role: nextRole,
    bookingEnabled: appAccessToWrite.find((row) => row.module === "BOOKING")?.enabled ?? false,
  };
  const dashboardSectionsToStore =
    dashboardSections && actorIsOwner
      ? turnOffUnavailableSections(dashboardSections, sectionContext)
      : sectionsForcedOffWithoutBooking(sectionContext.bookingEnabled);
  const accountingSectionsToStore = accountingSections && actorIsOwner ? accountingSections : null;

  if (priceListIds.length > 0) {
    const foundLists = await prisma.priceList.findMany({
      where: { id: { in: priceListIds } },
      select: { id: true },
    });

    if (foundLists.length !== priceListIds.length) {
      return { ok: false, reason: "INVALID_INPUT" };
    }
  }

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = new Date(Date.now() + INVITE_TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.invite.updateMany({
      where: {
        companyId,
        email,
        status: "PENDING",
      },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
      },
    });

    const invite = await tx.invite.create({
      data: {
        companyId,
        email,
        role: nextRole,
        username,
        warehouseEmail,
        phoneNumber,
        address,
        description,
        logoPath,
        usernameDisplayColor,
        priceListId,
        priceListIds,
        dashboardSections: dashboardSectionsToStore,
        ...(accountingSectionsToStore ? { accountingSections: accountingSectionsToStore } : {}),
        status: "PENDING",
        tokenHash,
        expiresAt,
        createdByUserId: params.actorUserId,
      },
      select: {
        id: true,
      },
    });

    if (permissions.length > 0) {
      await tx.invitePermission.createMany({
        data: permissions.map((permission) => ({
          inviteId: invite.id,
          permission,
        })),
      });
    }

    await tx.inviteAppAccess.createMany({
      data: appAccessToWrite.map((row) => ({
        inviteId: invite.id,
        ...row,
      })),
    });
  });

  await deliverInvite({
    email,
    token,
  });

  await logAuthEvent({
    type: AuthEventType.INVITE_SENT,
    userId: params.actorUserId,
    companyId,
    email,
    ip: params.ip,
    userAgent: params.userAgent,
    meta: {
      invitedEmail: email,
      role: nextRole,
      username,
      warehouseEmail,
      phoneNumber,
      address,
      logoPath,
      usernameDisplayColor,
      priceListId,
      permissions,
    },
  });

  return { ok: true };
}
