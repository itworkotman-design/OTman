import { NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { getActiveMembership } from "@/lib/auth/membership";
import { getModuleAccess } from "@/lib/users/access";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json(
      { ok: false, reason: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  if (!session.activeCompanyId) {
    return NextResponse.json(
      { ok: false, reason: "TENANT_SELECTION_REQUIRED" },
      { status: 409 }
    );
  }

  const actorMembership = await getActiveMembership({
    userId: session.userId,
    companyId: session.activeCompanyId,
  });

  if (!actorMembership || !getModuleAccess(actorMembership, "USER_MANAGEMENT").enabled) {
    return NextResponse.json(
      { ok: false, reason: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const memberships = await prisma.membership.findMany({
    where: {
      companyId: session.activeCompanyId,
    },
    select: {
      id: true,
      role: true,
      status: true,
      createdAt: true,
      warehouseEmail: true,
      includedKm: true,
      membershipPriceLists: {
        select: {
          priceListId: true,
        },
      },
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
      dashboardSections: {
        select: {
          section: true,
          enabled: true,
        },
      },
      accountingSections: {
        select: {
          section: true,
          enabled: true,
        },
      },
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          phoneNumber: true,
          address: true,
          description: true,
          logoPath: true,
          usernameDisplayColor: true,
          status: true,
          mainPickupAddressId: true,
          mainPickupAddress: {
            select: { id: true, name: true, isActive: true },
          },
        },
      },
    },
    orderBy: [
      { role: "asc" },
      { createdAt: "desc" },
    ],
  });

  const onlineThreshold = new Date(Date.now() - 180_000);
  const onlineSessions =
    memberships.length === 0
      ? []
      : await prisma.session.findMany({
          where: {
            userId: {
              in: memberships.map((membership) => membership.user.id),
            },
            activeCompanyId: session.activeCompanyId,
            revokedAt: null,
            expiresAt: {
              gt: new Date(),
            },
            lastSeenAt: {
              gte: onlineThreshold,
            },
          },
          select: {
            userId: true,
          },
          distinct: ["userId"],
        });

  const onlineUserIds = new Set(onlineSessions.map((item) => item.userId));

  const lastSeenData =
    memberships.length === 0
      ? []
      : await prisma.session.groupBy({
          by: ["userId"],
          where: {
            userId: { in: memberships.map((m) => m.user.id) },
          },
          _max: { lastSeenAt: true },
        });

  const lastSeenMap = new Map(
    lastSeenData.map((d) => [d.userId, d._max.lastSeenAt]),
  );

  return NextResponse.json(
    {
      ok: true,
      memberships: memberships.map(({ membershipPriceLists, ...membership }) => ({
        ...membership,
        priceListIds: membershipPriceLists.map((mpl) => mpl.priceListId),
        isOnline: onlineUserIds.has(membership.user.id),
        lastSeenAt: lastSeenMap.get(membership.user.id) ?? null,
      })),
    },
    { status: 200 }
  );
}
