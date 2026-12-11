import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { logActivityEvent } from "@/lib/auth/activityLog";
import { canEditOrders } from "@/lib/users/orderAccess";
import { optionalBoolean, optionalCoordinate, optionalPriceNumber, optionalString, optionalStringArray, safeInteger, safeNumber } from "@/lib/orders/normalizeOrderInput";
import { getOptionalEmailError, getOptionalPhoneError, normalizeOptionalEmail, normalizeOptionalPhone } from "@/lib/orders/contactValidation";
import {
  getExtraPickupApiError,
  normalizeExtraPickups,
  parseExtraPickups,
  readStoredExtraPickups,
} from "@/lib/orders/extraPickups";
import { resolveExtraPickupCustomAddresses } from "@/lib/orders/resolveExtraPickupCustomAddresses";
import { buildOrderSummaries } from "@/lib/orders/buildOrderSummaries";
import { buildOrderItemsFromCards } from "@/lib/orders/buildOrderItemsFromCards";
import { getBookingCatalog } from "@/lib/booking/catalog/getBookingCatalog";
import { getWebsiteOrderCatalog } from "@/lib/content/websiteOrderCatalog";
import { sendExtraPickupNotificationEmail, sendOrderNotificationEmail } from "@/lib/orders/orderNotificationEmail";
import {
  buildOrderEventSnapshot,
  type OrderEventProductChange,
  createOrderStatusChangedEvent,
  createOrderUpdatedEvent,
  diffOrderEventSnapshots,
} from "@/lib/orders/orderEvents";
import {
  type CatalogProduct,
  type CatalogSpecialOption,
  normalizeSavedProductCard,
  type SavedProductCard,
} from "@/app/_components/Dahsboard/booking/create/_types/productCard";
import { getProductDeliveryTypeLabel } from "@/lib/products/deliveryTypes";
import { resolveOutdatedCapacityNotifications, resolveAllOrderNotifications } from "@/lib/orders/orderNotifications";
import type { AppPermission } from "@/lib/users/types";
import { ORDER_SLOT_LIMIT, countOrdersInDeliverySlot, isDeliverySlotOverCapacity } from "@/lib/orders/capacity";
import { getVisibleCustomPickupAddress } from "@/lib/pickupAddresses/visibility";
import { isNoPickupAddress } from "@/lib/orders/noPickupAddress";
import { findForbiddenAddressRemoval, isPickupLockedForCards } from "@/lib/orders/addressRemovalAccess";
import {
  createCapacityAlert,
  createContactCustomerAlert,
  createExtraPickupAlert,
  createNoDeliveryDateAlert,
  createNoSubcontractorAlert,
  createPlumberAlert,
  createSubcontractorPriceAlert,
  createTodayDeliveryAlert,
} from "@/lib/orders/alerts";
import { cancelledOrderPartnerData } from "@/lib/orders/cancelledOrderPartner";
import { isAllowedWebsiteOrderStatus, normalizeOrderStatus } from "@/lib/orders/statusPresentation";
import { createOrderActionToken } from "@/lib/orders/orderActionToken";
import { buildWordpressExtraPickupContacts, getWordpressExtraPickupAddresses, toWordpressMetaRecord } from "@/lib/integrations/wordpress/orderMeta";
import { applyOrderPricingSnapshot, getSavedOrderPricingSnapshot } from "@/lib/booking/pricing/snapshot";
import {
  buildOrderPricingSnapshot,
  clampOrderPrice,
  getPricingSnapshotCustomDeviationDescription,
  getPricingSnapshotCustomDeviationPrice,
  getPricingSnapshotCustomDeviationSubcontractorPrice,
  getPricingSnapshotNulledOrderExtraKeysForCustomer,
  getPricingSnapshotNulledOrderExtraKeysForSubcontractor,
  getPricingSnapshotAdjustmentLines,
} from "@/lib/orders/orderTotals";
import { resolveOrderAdjustments, storedAdjustmentLines } from "@/lib/booking/pricing/adjustmentLines";

type ProductChangeValue = {
  label: string;
  value: string;
};

// The value a text field will have after this PATCH: a field missing from the
// request keeps its stored value, one submitted empty is cleared (matching what
// the update writes). Used for the history snapshot, notification email and
// capacity/GSM sync so a cleared field isn't reported as unchanged.
function patchedString(raw: unknown, existing: string | null) {
  return raw === undefined ? existing : optionalString(raw);
}

function formatList(values: string[]) {
  return values.length > 0 ? values.join(", ") : "-";
}
function buildOptionLookup(products: CatalogProduct[], specialOptions: CatalogSpecialOption[]) {
  const optionLookup = new Map<string, string>();

  for (const product of products) {
    optionLookup.set(product.id, product.label);

    for (const option of product.options) {
      optionLookup.set(option.id, option.label);
    }

    for (const section of product.customSections) {
      optionLookup.set(section.id, section.title || section.id);

      for (const option of section.options) {
        optionLookup.set(option.id, option.label || option.code || option.id);
      }
    }
  }

  for (const option of specialOptions) {
    optionLookup.set(option.id, option.label || option.code || option.id);
  }

  return optionLookup;
}

function describeCustomSelections(card: SavedProductCard, optionLookup: Map<string, string>) {
  if (card.customSectionSelections.length === 0) {
    return "-";
  }

  return card.customSectionSelections
    .map((selection) => {
      const sectionLabel = optionLookup.get(selection.sectionId) || selection.sectionId;
      const optionLabels = selection.optionIds.map((optionId) => optionLookup.get(optionId) || optionId);

      return `${sectionLabel}: ${formatList(optionLabels)}`;
    })
    .join(" | ");
}

function getProductCardValues(card: SavedProductCard, optionLookup: Map<string, string>, productLookup: Map<string, CatalogProduct>) {
  const productLabel = card.productId ? optionLookup.get(card.productId) || card.productId : "Unselected product";
  const product = card.productId ? (productLookup.get(card.productId) ?? null) : null;
  const values: ProductChangeValue[] = [
    { label: "Product", value: productLabel },
    {
      label: "Model number",
      value: card.modelNumber.trim() || "-",
    },
    {
      label: "Delivery type",
      value: product?.allowDeliveryTypes && card.deliveryType ? getProductDeliveryTypeLabel(product.deliveryTypes, card.deliveryType) : "-",
    },
    { label: "Amount", value: String(card.amount) },
  ];

  if (card.peopleCount !== 1) {
    values.push({ label: "People count", value: String(card.peopleCount) });
  }

  if (card.hoursInput !== 1) {
    values.push({ label: "Hours", value: String(card.hoursInput) });
  }

  if (card.selectedInstallOptionIds.length > 0) {
    values.push({
      label: "Install options",
      value: formatList(card.selectedInstallOptionIds.map((optionId) => optionLookup.get(optionId) || optionId)),
    });
  }

  if (card.selectedExtraOptionIds.length > 0) {
    values.push({
      label: "Extra options",
      value: formatList(card.selectedExtraOptionIds.map((optionId) => optionLookup.get(optionId) || optionId)),
    });
  }

  if (card.selectedReturnOptionId) {
    values.push({
      label: "Return option",
      value: optionLookup.get(card.selectedReturnOptionId) || card.selectedReturnOptionId,
    });
  }

  if (card.demontEnabled) {
    values.push({ label: "Demont", value: "Yes" });
  }

  if (card.selectedTimeOptionIds.length > 0) {
    values.push({
      label: "Time options",
      value: formatList(card.selectedTimeOptionIds.map((optionId) => optionLookup.get(optionId) || optionId)),
    });
  }

  if (card.extraTimeHours !== 0.5) {
    values.push({
      label: "Extra time hours",
      value: String(card.extraTimeHours),
    });
  }

  if (card.extraPalletEnabled) {
    values.push({
      label: "Extra pallet",
      value: `${card.extraPalletQty}`,
    });
  }

  if (card.etterEnabled) {
    values.push({
      label: "Etter",
      value: `${card.etterQty}`,
    });
  }

  if (card.customSectionSelections.length > 0) {
    values.push({
      label: "Custom selections",
      value: describeCustomSelections(card, optionLookup),
    });
  }

  return values;
}

function diffProductCards(
  previousCards: SavedProductCard[],
  nextCards: SavedProductCard[],
  optionLookup: Map<string, string>,
  productLookup: Map<string, CatalogProduct>,
): OrderEventProductChange[] {
  const previousMap = new Map(previousCards.map((card) => [card.cardId, card]));
  const nextMap = new Map(nextCards.map((card) => [card.cardId, card]));
  const cardIds = Array.from(new Set([...previousMap.keys(), ...nextMap.keys()])).sort((a, b) => a - b);

  const productChanges: OrderEventProductChange[] = [];

  for (const cardId of cardIds) {
    const previousCard = previousMap.get(cardId);
    const nextCard = nextMap.get(cardId);
    const titleSource = nextCard ?? previousCard;

    if (!titleSource) {
      continue;
    }

    const productLabel = titleSource.productId ? optionLookup.get(titleSource.productId) || titleSource.productId : `Product card ${cardId}`;
    const title = `${productLabel} (card ${cardId})`;

    if (!previousCard && nextCard) {
      productChanges.push({
        cardId,
        title,
        changeType: "ADDED",
        changes: getProductCardValues(nextCard, optionLookup, productLookup).map((item) => ({
          label: item.label,
          previousValue: "-",
          nextValue: item.value,
        })),
      });
      continue;
    }

    if (previousCard && !nextCard) {
      productChanges.push({
        cardId,
        title,
        changeType: "REMOVED",
        changes: getProductCardValues(previousCard, optionLookup, productLookup).map((item) => ({
          label: item.label,
          previousValue: item.value,
          nextValue: "-",
        })),
      });
      continue;
    }

    if (!previousCard || !nextCard) {
      continue;
    }

    const previousValues = getProductCardValues(previousCard, optionLookup, productLookup);
    const nextValues = getProductCardValues(nextCard, optionLookup, productLookup);
    const valueLabels = Array.from(new Set([...previousValues.map((item) => item.label), ...nextValues.map((item) => item.label)]));
    const cardChanges = valueLabels
      .map((label) => {
        const previousValue = previousValues.find((item) => item.label === label)?.value || "-";
        const nextValue = nextValues.find((item) => item.label === label)?.value || "-";

        if (previousValue === nextValue) {
          return null;
        }

        return {
          label,
          previousValue,
          nextValue,
        };
      })
      .filter((change): change is OrderEventProductChange["changes"][number] => change !== null);

    if (cardChanges.length > 0) {
      productChanges.push({
        cardId,
        title,
        changeType: "UPDATED",
        changes: cardChanges,
      });
    }
  }

  return productChanges;
}

export async function GET(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  if (!session.activeCompanyId) {
    return NextResponse.json({ ok: false, reason: "TENANT_SELECTION_REQUIRED" }, { status: 409 });
  }

  const { orderId } = await params;

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      companyId: session.activeCompanyId,
    },
    select: {
      id: true,
      displayId: true,
      legacyWordpressOrderId: true,
      priceListId: true,
      customerMembershipId: true,
      productCardsSnapshot: true,
      pricingSnapshot: true,
      orderNumber: true,
      description: true,
      modelNr: true,
      deliveryDate: true,
      timeWindow: true,
      expressDelivery: true,
      contactCustomerForCustomTimeWindow: true,
      customTimeContactNote: true,
      pickupAddress: true,
      customPickupAddressId: true,
      customPickupAddressName: true,
      pickupLatitude: true,
      pickupLongitude: true,
      extraPickupAddress: true,
      extraPickupContacts: true,
      legacyWordpressRawMeta: true,
      deliveryAddress: true,
      deliveryLatitude: true,
      deliveryLongitude: true,
      returnAddress: true,
      customReturnAddressId: true,
      returnLatitude: true,
      returnLongitude: true,
      drivingDistance: true,
      customerName: true,
      customerLabel: true,
      phone: true,
      phoneTwo: true,
      email: true,
      customerComments: true,
      floorNo: true,
      lift: true,
      cashierName: true,
      cashierPhone: true,
      subcontractorMembershipId: true,
      subcontractor: true,
      driver: true,
      secondDriver: true,
      driverInfo: true,
      licensePlate: true,
      deviation: true,
      feeExtraWork: true,
      extraWorkMinutes: true,
      feeAddToOrder: true,
      statusNotes: true,
      status: true,
      completedAt: true,
      dontSendEmail: true,
      priceExVat: true,
      priceSubcontractor: true,
      rabatt: true,
      dnbDiscount: true,
      leggTil: true,
      subcontractorMinus: true,
      subcontractorPlus: true,
      lastEditedByMembershipId: true,
      createdAt: true,
      createdByMembership: {
        select: {
          user: {
            select: {
              username: true,
              email: true,
            },
          },
        },
      },
      lastEditedByMembership: {
        select: {
          user: {
            select: {
              username: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ ok: false, reason: "NOT_FOUND" }, { status: 404 });
  }

  // Only the order editor and the read-only order view fetch this (once, when the order is opened; nothing polls it),
  // so each call is one "opened the order" in the service log's [activity] trail.
  logActivityEvent(
    { email: session.email, activeCompanySlug: session.activeCompanySlug ?? null },
    `OPEN order ${order.displayId ? `#${order.displayId}` : order.id}`,
  );

  const wordpressRawMeta = toWordpressMetaRecord(order.legacyWordpressRawMeta);
  const fallbackExtraPickupAddresses =
    order.extraPickupAddress.length > 0 ? order.extraPickupAddress : getWordpressExtraPickupAddresses(wordpressRawMeta);

  const extraPickupContacts = Array.isArray(order.extraPickupContacts)
    ? order.extraPickupContacts
    : buildWordpressExtraPickupContacts(fallbackExtraPickupAddresses);
  const defaultPriceList = order.priceListId
    ? null
    : await prisma.priceList.findUnique({
        where: { code: "DEFAULT" },
        select: { id: true },
      });
  const effectivePriceListId = order.priceListId ?? defaultPriceList?.id ?? null;
  const normalizedProductCards = Array.isArray(order.productCardsSnapshot)
    ? order.productCardsSnapshot.map((card, index) => normalizeSavedProductCard(card as Partial<SavedProductCard>, index))
    : [];

  return NextResponse.json({
    ok: true,
    order: {
      id: order.id,
      displayId: order.displayId ?? 0,
      legacyWordpressOrderId: order.legacyWordpressOrderId,
      // Decides old vs. full-distance km pricing (usesFullDistanceKmPricing).
      createdAt: order.createdAt,
      priceListId: effectivePriceListId ?? "",
      customerMembershipId: order.customerMembershipId ?? "",
      productCards: normalizedProductCards,
      orderNumber: order.orderNumber ?? "",
      description: order.description ?? "",
      modelNr: order.modelNr ?? "",
      deliveryDate: order.deliveryDate ?? "",
      timeWindow: order.timeWindow ?? "",
      expressDelivery: order.expressDelivery,
      contactCustomerForCustomTimeWindow: order.contactCustomerForCustomTimeWindow,
      customTimeContactNote: order.customTimeContactNote ?? "",
      pickupAddress: order.pickupAddress ?? "",
      customPickupAddressId: order.customPickupAddressId ?? null,
      // The editor sends these back on save — without them a save would
      // overwrite the stored coordinates and saved return location with null.
      pickupLatitude: order.pickupLatitude ?? null,
      pickupLongitude: order.pickupLongitude ?? null,
      extraPickupAddress: fallbackExtraPickupAddresses,
      extraPickups: extraPickupContacts.map((pickup) => {
        const candidate =
          pickup && typeof pickup === "object" && !Array.isArray(pickup)
            ? (pickup as {
                address?: unknown;
                phone?: unknown;
                email?: unknown;
                sendEmail?: unknown;
                customPickupAddressId?: unknown;
                customPickupAddressName?: unknown;
                latitude?: unknown;
                longitude?: unknown;
              })
            : null;

        return {
          address: typeof candidate?.address === "string" ? candidate.address : "",
          phone: typeof candidate?.phone === "string" ? candidate.phone : "",
          email: typeof candidate?.email === "string" ? candidate.email : "",
          sendEmail: candidate?.sendEmail === false ? false : true,
          customPickupAddressId: typeof candidate?.customPickupAddressId === "string" ? candidate.customPickupAddressId : null,
          customPickupAddressName: typeof candidate?.customPickupAddressName === "string" ? candidate.customPickupAddressName : null,
          latitude: typeof candidate?.latitude === "number" ? candidate.latitude : null,
          longitude: typeof candidate?.longitude === "number" ? candidate.longitude : null,
        };
      }),
      deliveryAddress: order.deliveryAddress ?? "",
      deliveryLatitude: order.deliveryLatitude ?? null,
      deliveryLongitude: order.deliveryLongitude ?? null,
      returnAddress: order.returnAddress ?? "",
      customReturnAddressId: order.customReturnAddressId ?? null,
      returnLatitude: order.returnLatitude ?? null,
      returnLongitude: order.returnLongitude ?? null,
      drivingDistance: order.drivingDistance ?? "",
      legacyWordpressDrivingDistance: order.legacyWordpressOrderId
        ? (typeof wordpressRawMeta.total_km === "string" ? wordpressRawMeta.total_km : typeof wordpressRawMeta.driving_distance === "string" ? wordpressRawMeta.driving_distance : null)
        : null,
      customerName: order.customerName ?? "",
      customerLabel: order.customerLabel ?? "",
      customer: order.customerLabel ?? "",
      phone: order.phone ?? "",
      phoneTwo: order.phoneTwo ?? "",
      email: order.email ?? "",
      customerComments: order.customerComments ?? "",
      floorNo: order.floorNo ?? "",
      lift: order.lift ?? "",
      cashierName: order.cashierName ?? "",
      cashierPhone: order.cashierPhone ?? "",
      subcontractorMembershipId: order.subcontractorMembershipId ?? "",
      subcontractor: order.subcontractor ?? "",
      driver: order.driver ?? "",
      secondDriver: order.secondDriver ?? "",
      driverInfo: order.driverInfo ?? "",
      licensePlate: order.licensePlate ?? "",
      deviation: order.deviation ?? "",
      feeExtraWork: order.feeExtraWork,
      extraWorkMinutes: order.extraWorkMinutes,
      feeAddToOrder: order.feeAddToOrder,
      statusNotes: order.statusNotes ?? "",
      status: normalizeOrderStatus(order.status),
      dontSendEmail: order.dontSendEmail,
      priceExVat: order.priceExVat,
      priceSubcontractor: order.priceSubcontractor,
      pricingSnapshot: order.pricingSnapshot,
      rabatt: order.rabatt ?? "",
      dnbDiscount: order.dnbDiscount,
      leggTil: order.leggTil ?? "",
      subcontractorMinus: order.subcontractorMinus ?? "",
      subcontractorPlus: order.subcontractorPlus ?? "",
      adjustmentLines: storedAdjustmentLines(getPricingSnapshotAdjustmentLines(order.pricingSnapshot), order),
      nulledOrderExtraKeysForCustomer: getPricingSnapshotNulledOrderExtraKeysForCustomer(order.pricingSnapshot),
      nulledOrderExtraKeysForSubcontractor: getPricingSnapshotNulledOrderExtraKeysForSubcontractor(order.pricingSnapshot),
      customDeviationPrice: getPricingSnapshotCustomDeviationPrice(order.pricingSnapshot),
      customDeviationSubcontractorPrice: getPricingSnapshotCustomDeviationSubcontractorPrice(order.pricingSnapshot),
      customDeviationDescription: getPricingSnapshotCustomDeviationDescription(order.pricingSnapshot) ?? "",
      createdBy: order.createdByMembership?.user.username || order.createdByMembership?.user.email || "",
      createdByEmail: order.createdByMembership?.user.email ?? "",
      createdByName: order.createdByMembership?.user.username || order.createdByMembership?.user.email || "",
      lastEditedBy: order.lastEditedByMembership?.user.username || order.lastEditedByMembership?.user.email || "",
    },
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  if (!session.activeCompanyId) {
    return NextResponse.json({ ok: false, reason: "TENANT_SELECTION_REQUIRED" }, { status: 409 });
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
      membershipPriceLists: {
        select: { priceListId: true },
      },
      company: {
        select: {
          orderEmailsEnabled: true,
        },
      },
      user: {
        select: {
          username: true,
          email: true,
        },
      },
      permissions: {
        select: {
          permission: true,
        },
      },
    },
  });

  if (!membership) {
    return NextResponse.json({ ok: false, reason: "FORBIDDEN" }, { status: 403 });
  }

  const permissions = membership.permissions.map((p): AppPermission => p.permission);

  if (!canEditOrders(membership.role, permissions)) {
    return NextResponse.json({ ok: false, reason: "FORBIDDEN" }, { status: 403 });
  }

  const { orderId } = await params;
  const body = await req.json().catch(() => null);

  if (!body || !Array.isArray(body.productCards) || body.productCards.length === 0) {
    return NextResponse.json({ ok: false, reason: "INVALID_PRODUCT_CARDS" }, { status: 400 });
  }

  const existingOrder = await prisma.order.findFirst({
    where: {
      id: orderId,
      companyId: session.activeCompanyId,
    },
    select: {
      id: true,
      companyId: true,
      displayId: true,
      orderNumber: true,
      productCardsSnapshot: true,
      pricingSnapshot: true,
      priceListId: true,
      customerMembershipId: true,
      customerLabel: true,
      createdAt: true,
      status: true,
      completedAt: true,
      paidAt: true,
      invoicedAt: true,
      isWebsiteOrder: true,
      websiteOrderKind: true,
      approvedAt: true,
      rejectedAt: true,
      actionToken: true,
      statusNotes: true,
      customerName: true,
      deliveryDate: true,
      timeWindow: true,
      expressDelivery: true,
      contactCustomerForCustomTimeWindow: true,
      customTimeContactNote: true,
      pickupAddress: true,
      customPickupAddressId: true,
      customPickupAddressName: true,
      pickupLatitude: true,
      pickupLongitude: true,
      extraPickupAddress: true,
      extraPickupContacts: true,
      deliveryAddress: true,
      returnAddress: true,
      drivingDistance: true,
      phone: true,
      phoneTwo: true,
      email: true,
      customerComments: true,
      description: true,
      productsSummary: true,
      deliveryTypeSummary: true,
      servicesSummary: true,
      cashierName: true,
      cashierPhone: true,
      subcontractor: true,
      driver: true,
      secondDriver: true,
      driverInfo: true,
      licensePlate: true,
      deviation: true,
      feeExtraWork: true,
      extraWorkMinutes: true,
      feeAddToOrder: true,
      dontSendEmail: true,
      priceExVat: true,
      priceSubcontractor: true,
      rabatt: true,
      dnbDiscount: true,
      leggTil: true,
      subcontractorMinus: true,
      subcontractorPlus: true,
      gsmLastTaskState: true,
    },
  });

  if (!existingOrder) {
    return NextResponse.json({ ok: false, reason: "NOT_FOUND" }, { status: 404 });
  }

  const productCards = (body.productCards as SavedProductCard[]).map((card, index) => normalizeSavedProductCard(card, index));
  const emailError = getOptionalEmailError(body.email);
  const phoneError = getOptionalPhoneError(body.phone);
  const phoneTwoError = getOptionalPhoneError(body.phoneTwo);
  const cashierPhoneError = getOptionalPhoneError(body.cashierPhone);

  if (emailError) {
    return NextResponse.json({ ok: false, reason: "INVALID_EMAIL", message: emailError }, { status: 400 });
  }

  if (phoneError) {
    return NextResponse.json({ ok: false, reason: "INVALID_PHONE", message: phoneError }, { status: 400 });
  }

  if (phoneTwoError) {
    return NextResponse.json({ ok: false, reason: "INVALID_PHONE_TWO", message: phoneTwoError }, { status: 400 });
  }

  if (cashierPhoneError) {
    return NextResponse.json(
      {
        ok: false,
        reason: "INVALID_CASHIER_PHONE",
        message: cashierPhoneError,
      },
      { status: 400 },
    );
  }

  const email = normalizeOptionalEmail(body.email);
  const phone = normalizeOptionalPhone(body.phone);
  const phoneTwo = normalizeOptionalPhone(body.phoneTwo);
  const cashierPhone = normalizeOptionalPhone(body.cashierPhone);
  const parsedBodyExtraPickups = body.extraPickups !== undefined ? parseExtraPickups(body.extraPickups) : null;

  if (parsedBodyExtraPickups) {
    const extraPickupError = getExtraPickupApiError(parsedBodyExtraPickups);

    if (extraPickupError) {
      return NextResponse.json(
        {
          ok: false,
          reason: "INVALID_EXTRA_PICKUP_CONTACT",
          message: extraPickupError,
        },
        { status: 400 },
      );
    }
  }

  const existingExtraPickups = normalizeExtraPickups(readStoredExtraPickups(existingOrder.extraPickupContacts));
  let extraPickups = body.extraPickups !== undefined ? normalizeExtraPickups(parsedBodyExtraPickups ?? []) : existingExtraPickups;

  if (body.extraPickups !== undefined) {
    const extraPickupResolution = await resolveExtraPickupCustomAddresses(extraPickups, session.userId, session.activeCompanyId);

    if (extraPickupResolution.invalidPickupIndex !== null) {
      return NextResponse.json(
        { ok: false, reason: "PICKUP_ADDRESS_NOT_AVAILABLE" },
        { status: 403 },
      );
    }

    extraPickups = extraPickupResolution.extraPickups;
  }

  const extraPickupContactsChanged = body.extraPickups !== undefined && JSON.stringify(extraPickups) !== JSON.stringify(existingExtraPickups);
  const isAdminOrOwner = membership.role === "OWNER" || membership.role === "ADMIN";

  if (
    findForbiddenAddressRemoval({
      isAdmin: isAdminOrOwner,
      pickupLocked: isPickupLockedForCards(productCards),
      submitted: { pickupAddress: body.pickupAddress, deliveryAddress: body.deliveryAddress },
      existing: { pickupAddress: existingOrder.pickupAddress, deliveryAddress: existingOrder.deliveryAddress },
    })
  ) {
    return NextResponse.json({ ok: false, reason: "ADDRESS_REMOVAL_ADMIN_ONLY", message: "Only admins can remove the pickup or delivery address." }, { status: 403 });
  }

  // Undefined means "don't touch this column" (Prisma skips undefined
  // fields in `update`) — only resolved to a real value (including an
  // explicit null, for switching back to a normal searched address) when
  // the request actually includes `customPickupAddressId`.
  let resolvedPickupAddress = optionalString(body.pickupAddress);
  let resolvedCustomPickupAddressId: string | null | undefined;
  let resolvedCustomPickupAddressName: string | null | undefined;
  let resolvedCustomPickupAddressPhone: string | null | undefined;
  let resolvedPickupLatitude: number | null | undefined;
  let resolvedPickupLongitude: number | null | undefined;

  if (Object.prototype.hasOwnProperty.call(body, "customPickupAddressId")) {
    // An order that needs no pickup (install/return only) must never carry a
    // saved pickup location, even if the client still submits a stale id —
    // otherwise the id would re-fill the address and GSM would dispatch the
    // driver to that store.
    const hasNoPickup = typeof body.pickupAddress === "string" && isNoPickupAddress(body.pickupAddress);
    const requestedCustomPickupAddressId = hasNoPickup ? null : optionalString(body.customPickupAddressId);

    if (requestedCustomPickupAddressId) {
      const customPickupAddress = await getVisibleCustomPickupAddress(
        requestedCustomPickupAddressId,
        session.userId,
        session.activeCompanyId,
      );

      if (!customPickupAddress) {
        return NextResponse.json(
          { ok: false, reason: "PICKUP_ADDRESS_NOT_AVAILABLE" },
          { status: 403 },
        );
      }

      resolvedPickupAddress = customPickupAddress.address;
      resolvedCustomPickupAddressId = customPickupAddress.id;
      resolvedCustomPickupAddressName = customPickupAddress.name;
      resolvedCustomPickupAddressPhone = customPickupAddress.phone;
      resolvedPickupLatitude = customPickupAddress.latitude;
      resolvedPickupLongitude = customPickupAddress.longitude;
    } else {
      resolvedCustomPickupAddressId = null;
      resolvedCustomPickupAddressName = null;
      resolvedCustomPickupAddressPhone = null;
      // Not a saved address — trust the client's own submitted coordinate
      // (from Mapbox, via our retrieve proxy) the same way its address text
      // already is, instead of discarding it.
      resolvedPickupLatitude = hasNoPickup ? null : optionalCoordinate(body.pickupLatitude, -90, 90);
      resolvedPickupLongitude = hasNoPickup ? null : optionalCoordinate(body.pickupLongitude, -180, 180);
    }
  }

  let resolvedReturnAddress = optionalString(body.returnAddress);
  let resolvedCustomReturnAddressId: string | null | undefined;
  let resolvedCustomReturnAddressName: string | null | undefined;
  let resolvedCustomReturnAddressPhone: string | null | undefined;
  let resolvedReturnLatitude: number | null | undefined;
  let resolvedReturnLongitude: number | null | undefined;

  if (Object.prototype.hasOwnProperty.call(body, "customReturnAddressId")) {
    // A blank return address must never carry a saved return location — the
    // id would otherwise re-fill it and GSM would create a return task.
    const hasNoReturn = typeof body.returnAddress === "string" && !body.returnAddress.trim();
    const requestedCustomReturnAddressId = hasNoReturn ? null : optionalString(body.customReturnAddressId);

    if (requestedCustomReturnAddressId) {
      const customReturnAddress = await getVisibleCustomPickupAddress(
        requestedCustomReturnAddressId,
        session.userId,
        session.activeCompanyId,
      );

      if (!customReturnAddress) {
        return NextResponse.json(
          { ok: false, reason: "RETURN_ADDRESS_NOT_AVAILABLE" },
          { status: 403 },
        );
      }

      resolvedReturnAddress = customReturnAddress.address;
      resolvedCustomReturnAddressId = customReturnAddress.id;
      resolvedCustomReturnAddressName = customReturnAddress.name;
      resolvedCustomReturnAddressPhone = customReturnAddress.phone;
      resolvedReturnLatitude = customReturnAddress.latitude;
      resolvedReturnLongitude = customReturnAddress.longitude;
    } else {
      resolvedCustomReturnAddressId = null;
      resolvedCustomReturnAddressName = null;
      resolvedCustomReturnAddressPhone = null;
      // Same as pickup: trust the client's own submitted coordinate for a
      // manually-found return address instead of discarding it.
      resolvedReturnLatitude = hasNoReturn ? null : optionalCoordinate(body.returnLatitude, -90, 90);
      resolvedReturnLongitude = hasNoReturn ? null : optionalCoordinate(body.returnLongitude, -180, 180);
    }
  }

  // A field that was submitted empty means "cleared" — only a field missing
  // from the request keeps its stored value. Used for the history snapshot and
  // notification email so a removed address shows up as a change.
  const nextPickupAddress = resolvedPickupAddress ?? (body.pickupAddress === undefined ? existingOrder.pickupAddress : null);
  const nextDeliveryAddress =
    optionalString(body.deliveryAddress) ?? (body.deliveryAddress === undefined ? existingOrder.deliveryAddress : null);
  const nextReturnAddress = resolvedReturnAddress ?? (body.returnAddress === undefined ? existingOrder.returnAddress : null);

  // A homepage white-goods order mixes products from several website price
  // lists and is only filed under the first one, so it is re-priced from the
  // same merged catalog it was booked from — its single list would drop or
  // misprice the products from the others.
  const catalog =
    existingOrder.websiteOrderKind === "WHITE_GOODS"
      ? await getWebsiteOrderCatalog()
      : await getBookingCatalog(existingOrder.priceListId ?? membership.membershipPriceLists[0]?.priceListId ?? null);
  const pricingSource = applyOrderPricingSnapshot({
    catalogProducts: catalog.products,
    catalogSpecialOptions: catalog.specialOptions,
    priceListSettings: catalog.priceListSettings,
    pricingSnapshot: getSavedOrderPricingSnapshot(productCards),
  });

  const summaries = buildOrderSummaries(productCards, pricingSource.catalogProducts, pricingSource.catalogSpecialOptions);

  const builtItems = buildOrderItemsFromCards(productCards, pricingSource.catalogProducts, pricingSource.catalogSpecialOptions);
  const optionLookup = buildOptionLookup(pricingSource.catalogProducts, pricingSource.catalogSpecialOptions);
  const productLookup = new Map(pricingSource.catalogProducts.map((product) => [product.id, product]));
  const previousProductCards = Array.isArray(existingOrder.productCardsSnapshot)
    ? existingOrder.productCardsSnapshot.map((card, index) => normalizeSavedProductCard(card as Partial<SavedProductCard>, index))
    : [];
  const productChanges = diffProductCards(previousProductCards, productCards, optionLookup, productLookup);
  const nextStatus = optionalString(body.status) ?? existingOrder.status;
  const normalizedNextStatus = normalizeOrderStatus(nextStatus);
  const normalizedExistingStatus = normalizeOrderStatus(existingOrder.status);
  const nextStatusNotes = patchedString(body.statusNotes, existingOrder.statusNotes);

  if (
    (normalizedNextStatus === "approved" || normalizedNextStatus === "rejected") &&
    !existingOrder.isWebsiteOrder
  ) {
    return NextResponse.json({ ok: false, reason: "NOT_A_WEBSITE_ORDER" }, { status: 400 });
  }

  // Only a change is checked, so legacy website orders already sitting in
  // approved stay editable (the editor sends the current status back on save).
  if (
    existingOrder.isWebsiteOrder &&
    normalizedNextStatus !== normalizedExistingStatus &&
    !isAllowedWebsiteOrderStatus(normalizedNextStatus)
  ) {
    return NextResponse.json({ ok: false, reason: "WEBSITE_ORDER_STATUS_NOT_ALLOWED" }, { status: 400 });
  }

  if (normalizedNextStatus === "rejected" && !nextStatusNotes) {
    return NextResponse.json({ ok: false, reason: "REJECTION_COMMENT_REQUIRED" }, { status: 400 });
  }

  const nextDnbDiscount = isAdminOrOwner
    ? optionalBoolean(body.dnbDiscount)
    : existingOrder.dnbDiscount;
  const resolvedAdjustments = resolveOrderAdjustments({
    submittedLines: body.adjustmentLines,
    fields: {
      rabatt: body.rabatt !== undefined ? optionalString(body.rabatt) : existingOrder.rabatt,
      leggTil: body.leggTil !== undefined ? optionalString(body.leggTil) : existingOrder.leggTil,
      subcontractorMinus: body.subcontractorMinus !== undefined
        ? optionalString(body.subcontractorMinus)
        : existingOrder.subcontractorMinus,
      subcontractorPlus: body.subcontractorPlus !== undefined
        ? optionalString(body.subcontractorPlus)
        : existingOrder.subcontractorPlus,
    },
    fieldsWereSubmitted:
      body.rabatt !== undefined ||
      body.leggTil !== undefined ||
      body.subcontractorMinus !== undefined ||
      body.subcontractorPlus !== undefined,
    existingLines: storedAdjustmentLines(getPricingSnapshotAdjustmentLines(existingOrder.pricingSnapshot), existingOrder),
  });
  const nextAdjustmentLines = resolvedAdjustments.lines;
  const nextRabatt = resolvedAdjustments.fields.rabatt;
  const nextSubcontractorMinus = resolvedAdjustments.fields.subcontractorMinus;
  const nextLeggTil = resolvedAdjustments.fields.leggTil;
  const nextSubcontractorPlus = resolvedAdjustments.fields.subcontractorPlus;
  const nextNulledOrderExtraKeysForCustomer =
    optionalStringArray(body.nulledOrderExtraKeysForCustomer) ??
    getPricingSnapshotNulledOrderExtraKeysForCustomer(existingOrder.pricingSnapshot);
  const nextNulledOrderExtraKeysForSubcontractor =
    optionalStringArray(body.nulledOrderExtraKeysForSubcontractor) ??
    getPricingSnapshotNulledOrderExtraKeysForSubcontractor(existingOrder.pricingSnapshot);
  const nextCustomDeviationPrice =
    body.customDeviationPrice !== undefined
      ? optionalPriceNumber(body.customDeviationPrice)
      : getPricingSnapshotCustomDeviationPrice(existingOrder.pricingSnapshot);
  const nextCustomDeviationSubcontractorPrice =
    body.customDeviationSubcontractorPrice !== undefined
      ? optionalPriceNumber(body.customDeviationSubcontractorPrice)
      : getPricingSnapshotCustomDeviationSubcontractorPrice(existingOrder.pricingSnapshot);
  const nextCustomDeviationDescription =
    body.customDeviationDescription !== undefined
      ? optionalString(body.customDeviationDescription)
      : getPricingSnapshotCustomDeviationDescription(existingOrder.pricingSnapshot);
  const pricingSnapshot = buildOrderPricingSnapshot({
    lines: builtItems,
    rabatt: nextRabatt,
    leggTil: nextLeggTil,
    subcontractorMinus: nextSubcontractorMinus,
    subcontractorPlus: nextSubcontractorPlus,
    fallbackCustomerTotalExVat: Math.round(safeNumber(body.priceExVat)),
    fallbackSubcontractorTotal: Math.round(safeNumber(body.priceSubcontractor)),
    nulledOrderExtraKeysForCustomer: nextNulledOrderExtraKeysForCustomer,
    nulledOrderExtraKeysForSubcontractor: nextNulledOrderExtraKeysForSubcontractor,
    customDeviationPrice: nextCustomDeviationPrice,
    customDeviationSubcontractorPrice: nextCustomDeviationSubcontractorPrice,
    customDeviationDescription: nextCustomDeviationDescription,
    adjustmentLines: nextAdjustmentLines,
  });
  const finalCustomerTotalExVat = pricingSnapshot.customer.totalExVat;
  const nextPriceSubcontractor = pricingSnapshot.subcontractor.total;

  // Cancelling an order with no partner fills in the configured placeholder
  // partner (CANCELLED_ORDER_PARTNER_EMAIL); an empty object otherwise.
  const cancelledPartner = await cancelledOrderPartnerData(prisma, {
    companyId: existingOrder.companyId,
    displayId: existingOrder.displayId,
    previousStatus: existingOrder.status,
    nextStatus: optionalString(body.status),
    partner: {
      subcontractorMembershipId: optionalString(body.subcontractorId),
      subcontractor: optionalString(body.subcontractor),
    },
  });

  const previousSnapshot = buildOrderEventSnapshot(existingOrder);
  const nextSnapshot = buildOrderEventSnapshot({
    displayId: existingOrder.displayId,
    orderNumber: patchedString(body.orderNumber, existingOrder.orderNumber),
    status: nextStatus,
    statusNotes: patchedString(body.statusNotes, existingOrder.statusNotes),
    customerLabel: optionalString(body.customerLabel) ?? existingOrder.customerLabel,
    customerName: patchedString(body.customerName, existingOrder.customerName),
    deliveryDate: patchedString(body.deliveryDate, existingOrder.deliveryDate),
    timeWindow: patchedString(body.timeWindow, existingOrder.timeWindow),
    expressDelivery: body.expressDelivery === undefined ? existingOrder.expressDelivery : optionalBoolean(body.expressDelivery),
    contactCustomerForCustomTimeWindow:
      body.contactCustomerForCustomTimeWindow === undefined
        ? existingOrder.contactCustomerForCustomTimeWindow
        : optionalBoolean(body.contactCustomerForCustomTimeWindow),
    customTimeContactNote: body.customTimeContactNote === undefined ? existingOrder.customTimeContactNote : optionalString(body.customTimeContactNote),
    pickupAddress: nextPickupAddress,
    extraPickupAddress: body.extraPickups !== undefined ? extraPickups.map((pickup) => pickup.address) : existingOrder.extraPickupAddress,
    deliveryAddress: nextDeliveryAddress,
    returnAddress: nextReturnAddress,
    drivingDistance: patchedString(body.drivingDistance, existingOrder.drivingDistance),
    phone: body.phone === undefined ? existingOrder.phone : phone,
    phoneTwo: body.phoneTwo === undefined ? existingOrder.phoneTwo : phoneTwo,
    email: body.email === undefined ? existingOrder.email : email,
    customerComments: patchedString(body.customerComments, existingOrder.customerComments),
    description: patchedString(body.description, existingOrder.description),
    productsSummary: summaries.productsSummary,
    deliveryTypeSummary: summaries.deliveryTypeSummary,
    servicesSummary: summaries.servicesSummary,
    cashierName: patchedString(body.cashierName, existingOrder.cashierName),
    cashierPhone: body.cashierPhone === undefined ? existingOrder.cashierPhone : cashierPhone,
    subcontractor: cancelledPartner.subcontractor ?? patchedString(body.subcontractor, existingOrder.subcontractor),
    driver: patchedString(body.driver, existingOrder.driver),
    secondDriver: patchedString(body.secondDriver, existingOrder.secondDriver),
    driverInfo: patchedString(body.driverInfo, existingOrder.driverInfo),
    licensePlate: patchedString(body.licensePlate, existingOrder.licensePlate),
    deviation: patchedString(body.deviation, existingOrder.deviation),
    feeExtraWork: optionalBoolean(body.feeExtraWork),
    extraWorkMinutes: optionalBoolean(body.feeExtraWork) ? safeInteger(body.extraWorkMinutes) : 0,
    feeAddToOrder: optionalBoolean(body.feeAddToOrder),
    dontSendEmail: optionalBoolean(body.dontSendEmail),
    priceExVat: Math.round(finalCustomerTotalExVat),
    priceSubcontractor: nextPriceSubcontractor,
    rabatt: nextRabatt,
    dnbDiscount: nextDnbDiscount,
    leggTil: nextLeggTil,
    subcontractorMinus: nextSubcontractorMinus,
    subcontractorPlus: nextSubcontractorPlus,
    gsmLastTaskState: existingOrder.gsmLastTaskState,
  });

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: {
        id: orderId,
      },
      data: {
        orderNumber: optionalString(body.orderNumber),
        description: optionalString(body.description),
        modelNr: optionalString(body.modelNr),

        deliveryDate: optionalString(body.deliveryDate),
        timeWindow: optionalString(body.timeWindow),
        expressDelivery: optionalBoolean(body.expressDelivery),
        contactCustomerForCustomTimeWindow: optionalBoolean(body.contactCustomerForCustomTimeWindow),
        customTimeContactNote: optionalString(body.customTimeContactNote),

        pickupAddress: resolvedPickupAddress,
        customPickupAddressId: resolvedCustomPickupAddressId,
        customPickupAddressName: resolvedCustomPickupAddressName,
        customPickupAddressPhone: resolvedCustomPickupAddressPhone,
        pickupLatitude: resolvedPickupLatitude,
        pickupLongitude: resolvedPickupLongitude,
        extraPickupAddress: extraPickups.map((pickup) => pickup.address),
        extraPickupContacts: extraPickups as unknown as Prisma.InputJsonValue,
        deliveryAddress: optionalString(body.deliveryAddress),
        deliveryLatitude: optionalCoordinate(body.deliveryLatitude, -90, 90),
        deliveryLongitude: optionalCoordinate(body.deliveryLongitude, -180, 180),
        returnAddress: resolvedReturnAddress,
        customReturnAddressId: resolvedCustomReturnAddressId,
        customReturnAddressName: resolvedCustomReturnAddressName,
        customReturnAddressPhone: resolvedCustomReturnAddressPhone,
        returnLatitude: resolvedReturnLatitude,
        returnLongitude: resolvedReturnLongitude,
        drivingDistance: optionalString(body.drivingDistance),

        customerMembershipId: optionalString(body.customerMembershipId) || existingOrder.customerMembershipId,

        lastEditedByMembershipId: membership.id,

        customerLabel: optionalString(body.customerLabel) || existingOrder.customerLabel,
        customerName: optionalString(body.customerName),
        phone,
        phoneTwo,
        email,

        customerComments: optionalString(body.customerComments),

        floorNo: optionalString(body.floorNo),
        lift: optionalString(body.lift),

        cashierName: optionalString(body.cashierName),
        cashierPhone,

        subcontractorMembershipId: cancelledPartner.subcontractorMembershipId ?? optionalString(body.subcontractorId),
        subcontractor: cancelledPartner.subcontractor ?? optionalString(body.subcontractor),

        driver: optionalString(body.driver),
        secondDriver: optionalString(body.secondDriver),
        driverInfo: optionalString(body.driverInfo),
        licensePlate: optionalString(body.licensePlate),

        deviation: optionalString(body.deviation),
        feeExtraWork: optionalBoolean(body.feeExtraWork),
        extraWorkMinutes: optionalBoolean(body.feeExtraWork) ? safeInteger(body.extraWorkMinutes) : 0,
        feeAddToOrder: optionalBoolean(body.feeAddToOrder),
        statusNotes: optionalString(body.statusNotes),
        status: optionalString(body.status),
        statusChangedAt:
          normalizeOrderStatus(optionalString(body.status)) !== normalizedExistingStatus ? new Date() : undefined,
        completedAt: normalizeOrderStatus(optionalString(body.status)) === "completed" && !existingOrder.completedAt ? new Date() : existingOrder.completedAt,
        paidAt: normalizeOrderStatus(optionalString(body.status)) === "paid" && !existingOrder.paidAt ? new Date() : existingOrder.paidAt,
        invoicedAt: normalizeOrderStatus(optionalString(body.status)) === "invoiced" && !existingOrder.invoicedAt ? new Date() : existingOrder.invoicedAt,
        approvedAt: normalizedNextStatus === "approved" && normalizedExistingStatus !== "approved" ? new Date() : existingOrder.approvedAt,
        rejectedAt: normalizedNextStatus === "rejected" && normalizedExistingStatus !== "rejected" ? new Date() : existingOrder.rejectedAt,
        actionToken:
          (normalizedNextStatus === "approved" || normalizedNextStatus === "rejected") && !existingOrder.actionToken
            ? createOrderActionToken()
            : existingOrder.actionToken,
        dontSendEmail: optionalBoolean(body.dontSendEmail),

        priceExVat: clampOrderPrice(finalCustomerTotalExVat),
        priceSubcontractor: clampOrderPrice(nextPriceSubcontractor),

        rabatt: nextRabatt,
        dnbDiscount: nextDnbDiscount,
        leggTil: nextLeggTil,
        subcontractorMinus: nextSubcontractorMinus,
        subcontractorPlus: nextSubcontractorPlus,

        productsSummary: summaries.productsSummary,
        deliveryTypeSummary: summaries.deliveryTypeSummary,
        servicesSummary: summaries.servicesSummary,

        productCardsSnapshot: productCards as unknown as Prisma.InputJsonValue,
        pricingSnapshot: pricingSnapshot as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.orderItem.deleteMany({
      where: {
        orderId,
      },
    });

    const MAX_SAFE_CENTS = 2_147_483_647;
    const clampCents = (v: number | null) =>
      v === null || Math.abs(v) > MAX_SAFE_CENTS ? null : v;

    for (const item of builtItems) {
      await tx.orderItem.create({
        data: {
          orderId,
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
          customerPriceCents: clampCents(item.customerPriceCents),
          subcontractorPriceCents: clampCents(item.subcontractorPriceCents),
          rawData: item.rawData ? (item.rawData as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      });
    }
  });

  const changes = diffOrderEventSnapshots(previousSnapshot, nextSnapshot);

  if (productChanges.length === 0 && changes.length === 1 && changes[0]?.field === "status") {
    await createOrderStatusChangedEvent(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      actor: {
        membershipId: membership.id,
        name: membership.user.username ?? null,
        email: membership.user.email,
        source: "USER",
      },
      fromStatus: previousSnapshot.status,
      toStatus: nextSnapshot.status,
      note: nextSnapshot.statusNotes,
    });
  } else {
    await createOrderUpdatedEvent(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      actor: {
        membershipId: membership.id,
        name: membership.user.username ?? null,
        email: membership.user.email,
        source: "USER",
      },
      changes,
      productChanges,
    });
  }

  try {
    const orderEmailsEnabled = membership.company?.orderEmailsEnabled !== false;
    if (orderEmailsEnabled) {
      const notificationOrder = {
        id: orderId,
        displayId: existingOrder.displayId,
        orderNumber: patchedString(body.orderNumber, existingOrder.orderNumber),
        customerLabel: optionalString(body.customerLabel) || existingOrder.customerLabel,
        deliveryDate: patchedString(body.deliveryDate, existingOrder.deliveryDate),
        pickupAddress: nextPickupAddress,
        extraPickupAddress: extraPickups.map((pickup) => pickup.address),
        deliveryAddress: nextDeliveryAddress,
        returnAddress: nextReturnAddress,
        drivingDistance: patchedString(body.drivingDistance, existingOrder.drivingDistance),
        timeWindow: patchedString(body.timeWindow, existingOrder.timeWindow),
        expressDelivery: body.expressDelivery === undefined ? existingOrder.expressDelivery : optionalBoolean(body.expressDelivery),
        description: patchedString(body.description, existingOrder.description),
        customerName: patchedString(body.customerName, existingOrder.customerName),
        email,
        phone,
        floorNo: optionalString(body.floorNo),
        lift: optionalString(body.lift),
        cashierName: patchedString(body.cashierName, existingOrder.cashierName),
        cashierPhone,
        status: optionalString(body.status) ?? existingOrder.status,
        createdAt: existingOrder.createdAt,
        productsSummary: summaries.productsSummary,
        priceExVat: finalCustomerTotalExVat,
      };

      await sendOrderNotificationEmail({
        kind: "updated",
        order: notificationOrder,
        items: builtItems,
      });

      for (const pickup of extraPickups) {
        if (!pickup.sendEmail) continue;

        const pickupEmail = normalizeOptionalEmail(pickup.email);
        if (!pickupEmail) continue;

        await sendExtraPickupNotificationEmail({
          order: notificationOrder,
          extraPickup: {
            address: pickup.address,
            phone: normalizeOptionalPhone(pickup.phone) ?? "",
            email: pickupEmail,
          },
        });
      }
    }
  } catch (error) {
    console.error("Failed to send order update notification email", error);
  }

  if (nextStatus !== existingOrder.status) {
    await resolveAllOrderNotifications(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      resolvedByMembershipId: membership.id,
    });
  }

  if (extraPickupContactsChanged) {
    await createExtraPickupAlert(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      extraPickups,
    });
  }

  await createPlumberAlert(prisma, {
    orderId,
    companyId: existingOrder.companyId,
  });

  await createSubcontractorPriceAlert(prisma, {
    orderId,
    companyId: existingOrder.companyId,
    customerPrice: finalCustomerTotalExVat,
    subcontractorPrice: nextPriceSubcontractor,
  });

  if (
    normalizeOrderStatus(nextStatus) === "completed" &&
    normalizeOrderStatus(existingOrder.status) !== "completed" &&
    !nextSnapshot.subcontractor
  ) {
    await createNoSubcontractorAlert(prisma, { orderId, companyId: existingOrder.companyId });
  }

  const nextDeliveryDate = patchedString(body.deliveryDate, existingOrder.deliveryDate);
  const nextTimeWindow = patchedString(body.timeWindow, existingOrder.timeWindow);
  const nextContactCustomer =
    body.contactCustomerForCustomTimeWindow === undefined
      ? existingOrder.contactCustomerForCustomTimeWindow
      : optionalBoolean(body.contactCustomerForCustomTimeWindow);
  const nextCustomTimeContactNote =
    optionalString(body.customTimeContactNote) ??
    existingOrder.customTimeContactNote ??
    "";

  await createTodayDeliveryAlert(prisma, {
    orderId,
    companyId: existingOrder.companyId,
    deliveryDate: nextDeliveryDate ?? "",
    timeWindow: nextTimeWindow,
  });

  await createNoDeliveryDateAlert(prisma, {
    orderId,
    companyId: existingOrder.companyId,
    deliveryDate: nextDeliveryDate,
  });

  await createContactCustomerAlert(prisma, {
    orderId,
    companyId: existingOrder.companyId,
    contactCustomer: nextContactCustomer,
    timeWindow: nextTimeWindow ?? "",
    note: nextCustomTimeContactNote,
  });

  if (nextDeliveryDate && nextTimeWindow) {
    await resolveOutdatedCapacityNotifications(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      deliveryDate: nextDeliveryDate,
      timeWindow: nextTimeWindow,
      resolvedByMembershipId: membership.id,
    });

    const slotCount = await countOrdersInDeliverySlot(prisma, {
      companyId: existingOrder.companyId,
      deliveryDate: nextDeliveryDate,
      timeWindow: nextTimeWindow,
      excludeOrderId: orderId,
    });

    const totalCountIncludingCurrent = slotCount + 1;

    await createCapacityAlert(prisma, {
      orderId,
      companyId: existingOrder.companyId,
      deliveryDate: nextDeliveryDate,
      timeWindow: nextTimeWindow,
      count: totalCountIncludingCurrent,
      limit: ORDER_SLOT_LIMIT,
      overCapacity: isDeliverySlotOverCapacity(
        totalCountIncludingCurrent,
        ORDER_SLOT_LIMIT,
      ),
    });
  }

  return NextResponse.json({
    ok: true,
    orderId,
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getAuthenticatedSession(req);

  if (!session) {
    return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });
  }

  if (!session.activeCompanyId) {
    return NextResponse.json({ ok: false, reason: "TENANT_SELECTION_REQUIRED" }, { status: 409 });
  }

  const membership = await prisma.membership.findFirst({
    where: {
      userId: session.userId,
      companyId: session.activeCompanyId,
      status: "ACTIVE",
    },
    select: {
      role: true,
    },
  });

  if (!membership) {
    return NextResponse.json({ ok: false, reason: "FORBIDDEN" }, { status: 403 });
  }

  const isAdminOrOwner = membership.role === "OWNER" || membership.role === "ADMIN";

  if (!isAdminOrOwner) {
    return NextResponse.json({ ok: false, reason: "FORBIDDEN" }, { status: 403 });
  }

  const { orderId } = await params;

  // A homepage order is never deleted: paid, refunded or invoiced, it's part
  // of the accounting trail (bokføringsloven). Cancel or decline it instead.
  const result = await prisma.order.deleteMany({
    where: {
      id: orderId,
      companyId: session.activeCompanyId,
      isWebsiteOrder: false,
    },
  });

  if (result.count === 0) {
    const websiteOrder = await prisma.order.findFirst({
      where: { id: orderId, companyId: session.activeCompanyId, isWebsiteOrder: true },
      select: { isWebsiteOrder: true },
    });
    if (websiteOrder) {
      return NextResponse.json({ ok: false, reason: "WEBSITE_ORDER_NOT_DELETABLE" }, { status: 409 });
    }
    return NextResponse.json({ ok: false, reason: "ORDER_NOT_FOUND" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
  });
}
