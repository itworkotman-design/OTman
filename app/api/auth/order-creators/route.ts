import { NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  hasFullAccess,
  isOrderCreatorAccess,
  isSubcontractorAccess,
} from "@/lib/users/access";
import type { AppPermission, Role } from "@/lib/users/types";

function getMembershipName(user: {
  email: string;
  username: string | null;
}) {
  return user.username?.trim() || user.email;
}

export async function GET(req: Request) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json(
      { ok: false, reason: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  if (!session.activeCompanyId) {
    return NextResponse.json(
      { ok: false, reason: "TENANT_SELECTION_REQUIRED" },
      { status: 409 },
    );
  }

  const url = new URL(req.url);
  const hasOrdersOnly = url.searchParams.get("hasOrders") === "true";
  const fromDate = url.searchParams.get("fromDate") || null;
  const toDate = url.searchParams.get("toDate") || null;

  const ordersDateFilter = fromDate || toDate
    ? { deliveryDate: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) } }
    : {};

  const memberships = await prisma.membership.findMany({
    where: {
      companyId: session.activeCompanyId,
      status: "ACTIVE",
      user: {
        status: "ACTIVE",
      },
      ...(hasOrdersOnly
        ? {
            OR: [
              { orders: { some: ordersDateFilter } },
              { createdOrders: { some: { ...ordersDateFilter, customerMembershipId: null } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      role: true,
      legacyWordpressUserId: true,
      warehouseEmail: true,
      includedKm: true,
      user: {
        select: {
          email: true,
          username: true,
          address: true,
          mainPickupAddress: {
            select: {
              id: true,
              name: true,
              address: true,
              latitude: true,
              longitude: true,
              isActive: true,
            },
          },
          mainReturnAddress: {
            select: {
              id: true,
              name: true,
              address: true,
              latitude: true,
              longitude: true,
              isActive: true,
            },
          },
        },
      },
      permissions: {
        select: {
          permission: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  const orderCreators = memberships
    .filter((membership) => {
      const permissions = membership.permissions.map(
        (p) => p.permission,
      ) as AppPermission[];

      if (isSubcontractorAccess(permissions)) {
        return false;
      }

      if (hasFullAccess(membership.role as Role)) return true;
      return isOrderCreatorAccess(permissions);
    })
    .map((membership) => {
      // An inactive main pickup address must not be usable as a default for
      // new orders — fall back to the plain address exactly as if none were
      // assigned.
      const activeMainPickupAddress =
        membership.user.mainPickupAddress?.isActive
          ? membership.user.mainPickupAddress
          : null;

      // Same rule for the default return to gjenvinning address: an inactive
      // one is ignored.
      const activeMainReturnAddress =
        membership.user.mainReturnAddress?.isActive
          ? membership.user.mainReturnAddress
          : null;

      return {
        id: membership.id,
        name: getMembershipName(membership.user),
        email: membership.user.email,
        warehouseEmail: membership.warehouseEmail?.trim() || "",
        // Free km override for this store's orders (see resolveIncludedKm).
        includedKm: membership.includedKm ?? null,
        address: activeMainPickupAddress
          ? activeMainPickupAddress.address
          : membership.user.address?.trim() || "",
        mainPickupAddress: activeMainPickupAddress
          ? {
              id: activeMainPickupAddress.id,
              name: activeMainPickupAddress.name,
              address: activeMainPickupAddress.address,
              latitude: activeMainPickupAddress.latitude,
              longitude: activeMainPickupAddress.longitude,
            }
          : null,
        mainReturnAddress: activeMainReturnAddress
          ? {
              id: activeMainReturnAddress.id,
              name: activeMainReturnAddress.name,
              address: activeMainReturnAddress.address,
              latitude: activeMainReturnAddress.latitude,
              longitude: activeMainReturnAddress.longitude,
            }
          : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({
    ok: true,
    orderCreators,
  });
}
