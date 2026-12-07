// lib/auth/inviteAccept.ts
import { AuthEventType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashInviteToken } from "@/lib/auth/inviteToken";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/createSession";
import { logAuthEvent } from "@/lib/auth/authEvent";
import { defaultAppAccessRows } from "@/lib/users/appAccessDefaults";
import { grantOwnerFullAccess } from "@/lib/users/ownerAccess";
import { normalizeDashboardSectionsInput, sectionsForcedOffWithoutBooking } from "@/lib/users/dashboardSections";
import { normalizeAccountingSectionsInput } from "@/lib/users/accountingSections";
import { syncArchiveRoleAssignment } from "@/lib/docArchive/roleSync";

type AcceptInviteResult =
  | {
      ok: true;
      userId: string;
      companyId: string;
      sessionToken: string;
      sessionExpiresAt: Date;
    }
  | {
      ok: false;
      reason:
        | "INVALID_INPUT"
        | "INVALID_INVITE"
        | "EXPIRED_INVITE"
        | "EMAIL_ALREADY_MEMBER";
    };

function preferInviteValue(
  inviteValue: string | null,
  existingValue: string | null,
) {
  const trimmedInvite =
    typeof inviteValue === "string" ? inviteValue.trim() : "";
  if (trimmedInvite) return trimmedInvite;
  return existingValue;
}

export async function acceptInvite(params: {
  token: string;
  password: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<AcceptInviteResult> {
  const token = params.token.trim();
  const password = params.password;

  if (!token || !password.trim()) {
    return { ok: false, reason: "INVALID_INPUT" };
  }

  const tokenHash = hashInviteToken(token);

  const invite = await prisma.invite.findUnique({
    where: {
      tokenHash,
    },
    select: {
      id: true,
      companyId: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      username: true,
      phoneNumber: true,
      address: true,
      description: true,
      logoPath: true,
      usernameDisplayColor: true,
      priceListId: true,
      warehouseEmail: true,
      mainPickupAddressId: true,
      priceListIds: true,
      dashboardSections: true,
      accountingSections: true,
      permissions: {
        select: {
          permission: true,
        },
      },
      appAccess: {
        select: {
          module: true,
          enabled: true,
          level: true,
        },
      },
    },
  });

  if (!invite || invite.status !== "PENDING") {
    return { ok: false, reason: "INVALID_INVITE" };
  }

  if (invite.expiresAt <= new Date()) {
    return { ok: false, reason: "EXPIRED_INVITE" };
  }

  const email = invite.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
    select: {
      id: true,
      username: true,
      phoneNumber: true,
      address: true,
      description: true,
      logoPath: true,
      usernameDisplayColor: true,
      mainPickupAddressId: true,
    },
  });

  if (existingUser) {
    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_companyId: {
          userId: existingUser.id,
          companyId: invite.companyId,
        },
      },
      select: {
        id: true,
      },
    });

    if (existingMembership) {
      return { ok: false, reason: "EMAIL_ALREADY_MEMBER" };
    }
  }

  let userId = existingUser?.id ?? "";

  await prisma.$transaction(async (tx) => {
    if (!existingUser) {
      const passwordHash = await hashPassword(password);

      const user = await tx.user.create({
        data: {
          email,
          username: invite.username?.trim() || null,
          phoneNumber: invite.phoneNumber?.trim() || null,
          address: invite.address?.trim() || null,
          description: invite.description?.trim() || null,
          logoPath: invite.logoPath?.trim() || null,
          usernameDisplayColor: invite.usernameDisplayColor?.trim() || null,
          mainPickupAddressId: invite.mainPickupAddressId || null,
          passwordHash,
          status: "ACTIVE",
        },
        select: {
          id: true,
        },
      });

      userId = user.id;
    } else {
      userId = existingUser.id;

      const passwordHash = await hashPassword(password);

      await tx.user.update({
        where: {
          id: existingUser.id,
        },
        data: {
          username: preferInviteValue(invite.username, existingUser.username),
          phoneNumber: preferInviteValue(
            invite.phoneNumber,
            existingUser.phoneNumber,
          ),
          address: preferInviteValue(invite.address, existingUser.address),
          description: preferInviteValue(
            invite.description,
            existingUser.description,
          ),
          logoPath: preferInviteValue(invite.logoPath, existingUser.logoPath),
          usernameDisplayColor: preferInviteValue(
            invite.usernameDisplayColor,
            existingUser.usernameDisplayColor,
          ),
          mainPickupAddressId: preferInviteValue(
            invite.mainPickupAddressId,
            existingUser.mainPickupAddressId,
          ),
          passwordHash,
          status: "ACTIVE",
        },
      });
    }

    const membership = await tx.membership.create({
      data: {
        userId,
        companyId: invite.companyId,
        role: invite.role,
        status: "ACTIVE",
        warehouseEmail: invite.warehouseEmail?.trim() || null,
      },
      select: {
        id: true,
      },
    });

    // Every list chosen in the invite; an invite sent before priceListIds
    // existed has only its single priceListId.
    const priceListIds =
      invite.priceListIds?.length ? invite.priceListIds : invite.priceListId ? [invite.priceListId] : [];

    if (priceListIds.length > 0) {
      await tx.membershipPriceList.createMany({
        data: priceListIds.map((priceListId) => ({ membershipId: membership.id, priceListId })),
      });
    }

    if (invite.permissions.length > 0) {
      await tx.membershipPermission.createMany({
        data: invite.permissions.map((item) => ({
          membershipId: membership.id,
          permission: item.permission,
        })),
      });
    }

    const appAccessRows =
      invite.appAccess.length > 0
        ? invite.appAccess.map((item) => ({
            module: item.module,
            enabled: item.enabled,
            level: item.level,
          }))
        : defaultAppAccessRows(
            invite.role,
            invite.permissions.map((item) => item.permission),
          );

    await tx.membershipAppAccess.createMany({
      data: appAccessRows.map((row) => ({
        membershipId: membership.id,
        ...row,
      })),
    });

    // The section switches chosen in the invite (lib/auth/inviteCreate.ts).
    // An invite sent before they were stored has none: Booking-dependent
    // sections then start off without Booking, everything else on.
    const bookingEnabled = appAccessRows.find((row) => row.module === "BOOKING")?.enabled ?? false;
    const dashboardSections =
      normalizeDashboardSectionsInput(invite.dashboardSections) ?? sectionsForcedOffWithoutBooking(bookingEnabled);
    const accountingSections = normalizeAccountingSectionsInput(invite.accountingSections);

    if (dashboardSections.length > 0) {
      await tx.membershipDashboardSection.createMany({
        data: dashboardSections.map((row) => ({ membershipId: membership.id, ...row })),
      });
    }

    if (accountingSections) {
      await tx.membershipAccountingSection.createMany({
        data: accountingSections.map((row) => ({ membershipId: membership.id, ...row })),
      });
    }

    // Owners always have every app and section, whatever the invite stored.
    if (invite.role === "OWNER") {
      await grantOwnerFullAccess(tx, membership.id);
    }

    await tx.invite.update({
      where: {
        id: invite.id,
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
      },
      select: {
        id: true,
      },
    });
  });

  await syncArchiveRoleAssignment(invite.companyId, invite.companyId, userId);

  const { sessionToken, sessionExpiresAt } = await createSession({
    userId,
    activeCompanyId: invite.companyId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  await logAuthEvent({
    type: AuthEventType.INVITE_ACCEPTED,
    userId,
    companyId: invite.companyId,
    email,
    ip: params.ip,
    userAgent: params.userAgent,
    meta: {
      inviteId: invite.id,
      role: invite.role,
      priceListId: invite.priceListId,
      permissions: invite.permissions.map((item) => item.permission),
    },
  });

  return {
    ok: true,
    userId,
    companyId: invite.companyId,
    sessionToken,
    sessionExpiresAt,
  };
}
