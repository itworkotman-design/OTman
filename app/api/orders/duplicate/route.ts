import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { reserveNextManualOrderNumber } from "@/lib/orders/orderNumber";
import { createPlumberAlert } from "@/lib/orders/alerts";
import {
  buildOrderEventSnapshot,
  createOrderCreatedEvent,
} from "@/lib/orders/orderEvents";

export async function POST(req: Request) {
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

  const membership = await prisma.membership.findFirst({
    where: {
      userId: session.userId,
      companyId: session.activeCompanyId,
      status: "ACTIVE",
    },
    select: {
      id: true,
      role: true,
      user: {
        select: {
          username: true,
          email: true,
        },
      },
    },
  });

  if (!membership) {
    return NextResponse.json(
      { ok: false, reason: "FORBIDDEN" },
      { status: 403 },
    );
  }

  const isAdminOrOwner =
    membership.role === "OWNER" || membership.role === "ADMIN";

  if (!isAdminOrOwner) {
    return NextResponse.json(
      { ok: false, reason: "FORBIDDEN" },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);

  const orderIds = Array.isArray(body?.orderIds)
    ? body.orderIds.filter(
        (value: unknown): value is string =>
          typeof value === "string" && value.trim().length > 0,
      )
    : [];

  if (orderIds.length === 0) {
    return NextResponse.json(
      { ok: false, reason: "INVALID_ORDER_IDS" },
      { status: 400 },
    );
  }

  const sourceOrders = await prisma.order.findMany({
    where: {
      id: { in: orderIds },
      companyId: session.activeCompanyId,
    },
    include: {
      items: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (sourceOrders.length === 0) {
    return NextResponse.json(
      { ok: false, reason: "ORDERS_NOT_FOUND" },
      { status: 404 },
    );
  }

  const duplicatedOrderIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    for (const sourceOrder of sourceOrders) {
      const reservedOrderNumber = await reserveNextManualOrderNumber(
        session.activeCompanyId!,
      );

      const sourceOrderNumber = sourceOrder.orderNumber ?? String(reservedOrderNumber);
      // Strip any existing copy suffix so copies of copies still branch from the original
      const baseOrderNumber = sourceOrderNumber.replace(/-\d+$/, "");
      const existingCopies = await tx.order.findMany({
        where: {
          companyId: session.activeCompanyId!,
          orderNumber: { startsWith: `${baseOrderNumber}-` },
        },
        select: { orderNumber: true },
      });

      const usedSuffixes = existingCopies
        .map((o) => {
          const suffix = o.orderNumber?.slice(baseOrderNumber.length + 1);
          const n = suffix ? parseInt(suffix, 10) : NaN;
          return !isNaN(n) && String(n) === suffix ? n : null;
        })
        .filter((n): n is number => n !== null);

      const nextSuffix = usedSuffixes.length > 0 ? Math.max(...usedSuffixes) + 1 : 1;
      const newOrderNumber = `${baseOrderNumber}-${nextSuffix}`;

      const newOrder = await tx.order.create({
        data: {
          companyId: sourceOrder.companyId,
          createdByMembershipId: sourceOrder.createdByMembershipId,
          lastEditedByMembershipId: null,
          customerMembershipId: sourceOrder.customerMembershipId,
          priceListId: sourceOrder.priceListId,

          legacyWordpressOrderId: null,
          displayId: reservedOrderNumber,
          orderNumber: newOrderNumber,

          customerLabel: sourceOrder.customerLabel,
          customerName: sourceOrder.customerName,

          description: sourceOrder.description,
          modelNr: sourceOrder.modelNr,

          deliveryDate: sourceOrder.deliveryDate,
          timeWindow: sourceOrder.timeWindow,
          expressDelivery: sourceOrder.expressDelivery,
          contactCustomerForCustomTimeWindow:
            sourceOrder.contactCustomerForCustomTimeWindow,
          customTimeContactNote: sourceOrder.customTimeContactNote,

          // Saved locations, coordinates and extra-pickup contacts are copied
          // with the address text — otherwise the copy loses the exact GSM
          // location and any warehouse name/phone.
          pickupAddress: sourceOrder.pickupAddress,
          customPickupAddressId: sourceOrder.customPickupAddressId,
          customPickupAddressName: sourceOrder.customPickupAddressName,
          customPickupAddressPhone: sourceOrder.customPickupAddressPhone,
          pickupLatitude: sourceOrder.pickupLatitude,
          pickupLongitude: sourceOrder.pickupLongitude,
          extraPickupAddress: sourceOrder.extraPickupAddress,
          extraPickupContacts:
            sourceOrder.extraPickupContacts === null
              ? undefined
              : (sourceOrder.extraPickupContacts as Prisma.InputJsonValue),
          deliveryAddress: sourceOrder.deliveryAddress,
          deliveryLatitude: sourceOrder.deliveryLatitude,
          deliveryLongitude: sourceOrder.deliveryLongitude,
          returnAddress: sourceOrder.returnAddress,
          customReturnAddressId: sourceOrder.customReturnAddressId,
          customReturnAddressName: sourceOrder.customReturnAddressName,
          customReturnAddressPhone: sourceOrder.customReturnAddressPhone,
          returnLatitude: sourceOrder.returnLatitude,
          returnLongitude: sourceOrder.returnLongitude,
          drivingDistance: sourceOrder.drivingDistance,

          phone: sourceOrder.phone,
          phoneTwo: sourceOrder.phoneTwo,
          email: sourceOrder.email,
          customerComments: sourceOrder.customerComments,

          floorNo: sourceOrder.floorNo,
          lift: sourceOrder.lift,

          cashierName: sourceOrder.cashierName,
          cashierPhone: sourceOrder.cashierPhone,

          subcontractorMembershipId: null,
          subcontractor: null,

          driver: null,
          secondDriver: null,
          driverInfo: sourceOrder.driverInfo,
          licensePlate: null,

          deviation: sourceOrder.deviation,
          feeExtraWork: sourceOrder.feeExtraWork,
          extraWorkMinutes: sourceOrder.extraWorkMinutes,
          feeAddToOrder: sourceOrder.feeAddToOrder,
          statusNotes: null,
          status: "processing",
          dontSendEmail: sourceOrder.dontSendEmail,

          priceExVat: sourceOrder.priceExVat,
          priceSubcontractor: sourceOrder.priceSubcontractor,

          rabatt: sourceOrder.rabatt,
          leggTil: sourceOrder.leggTil,
          subcontractorMinus: sourceOrder.subcontractorMinus,
          subcontractorPlus: sourceOrder.subcontractorPlus,

          productsSummary: sourceOrder.productsSummary,
          deliveryTypeSummary: sourceOrder.deliveryTypeSummary,
          servicesSummary: sourceOrder.servicesSummary,

          productCardsSnapshot:
            sourceOrder.productCardsSnapshot as Prisma.InputJsonValue,
        },
      });

      duplicatedOrderIds.push(newOrder.id);

      if (sourceOrder.items.length > 0) {
        await tx.orderItem.createMany({
          data: sourceOrder.items.map((item) => ({
            orderId: newOrder.id,
            cardId: item.cardId,
            productId: item.productId,
            productCode: item.productCode,
            productName: item.productName,
            deliveryType: item.deliveryType,
            itemType: item.itemType,
            optionId: item.optionId,
            optionCode: item.optionCode,
            optionLabel: item.optionLabel,
            quantity: item.quantity,
            customerPriceCents: item.customerPriceCents,
            subcontractorPriceCents: item.subcontractorPriceCents,
            rawData: item.rawData as
              | Prisma.InputJsonValue
              | Prisma.NullTypes.JsonNull,
          })),
        });
      }

      await createOrderCreatedEvent(tx, {
        orderId: newOrder.id,
        companyId: newOrder.companyId,
        actor: {
          membershipId: membership.id,
          name: membership.user.username ?? null,
          email: membership.user.email,
          source: "USER",
        },
        snapshot: buildOrderEventSnapshot({
          displayId: newOrder.displayId,
          orderNumber: newOrder.orderNumber,
          status: newOrder.status,
          statusNotes: newOrder.statusNotes,
          customerLabel: newOrder.customerLabel,
          customerName: newOrder.customerName,
          deliveryDate: newOrder.deliveryDate,
          timeWindow: newOrder.timeWindow,
          expressDelivery: newOrder.expressDelivery,
          contactCustomerForCustomTimeWindow:
            newOrder.contactCustomerForCustomTimeWindow,
          customTimeContactNote: newOrder.customTimeContactNote,
          pickupAddress: newOrder.pickupAddress,
          extraPickupAddress: newOrder.extraPickupAddress,
          deliveryAddress: newOrder.deliveryAddress,
          returnAddress: newOrder.returnAddress,
          drivingDistance: newOrder.drivingDistance,
          phone: newOrder.phone,
          phoneTwo: newOrder.phoneTwo,
          email: newOrder.email,
          customerComments: newOrder.customerComments,
          description: newOrder.description,
          productsSummary: newOrder.productsSummary,
          deliveryTypeSummary: newOrder.deliveryTypeSummary,
          servicesSummary: newOrder.servicesSummary,
          cashierName: newOrder.cashierName,
          cashierPhone: newOrder.cashierPhone,
          subcontractor: null,
          driver: null,
          secondDriver: null,
          driverInfo: newOrder.driverInfo,
          licensePlate: null,
          deviation: newOrder.deviation,
          feeExtraWork: newOrder.feeExtraWork,
          extraWorkMinutes: newOrder.extraWorkMinutes,
          feeAddToOrder: newOrder.feeAddToOrder,
          dontSendEmail: newOrder.dontSendEmail,
          priceExVat: newOrder.priceExVat,
          priceSubcontractor: newOrder.priceSubcontractor,
          rabatt: newOrder.rabatt,
          leggTil: newOrder.leggTil,
          subcontractorMinus: newOrder.subcontractorMinus,
          subcontractorPlus: newOrder.subcontractorPlus,
          gsmLastTaskState: newOrder.gsmLastTaskState,
        }),
        createdAt: newOrder.createdAt,
      });
    }
  });

  for (const orderId of duplicatedOrderIds) {
    await createPlumberAlert(prisma, { orderId, companyId: session.activeCompanyId! });
  }

  return NextResponse.json({
    ok: true,
    duplicatedCount: duplicatedOrderIds.length,
    orderIds: duplicatedOrderIds,
  });
}
