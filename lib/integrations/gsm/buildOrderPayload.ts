// path: lib/integrations/gsm/buildOrderPayload.ts
import type { Order, OrderItem } from "@prisma/client";
import { buildLegacyOrderSummaryGroups, buildOrderSummaryGroups, formatOrderSummaryText } from "@/lib/orders/orderSummary";
import { filterImpreciseAddressNotesForTask } from "@/lib/orders/addressPrecision";
import { osloWallClockToDate } from "@/lib/dates/isoDate";
import { computeLineKey } from "@/lib/booking/pricing/lineKey";
import { GsmOrderValidationError } from "@/lib/integrations/gsm/sendErrors";

type GsmContact = {
  name?: string;
  emails?: string[];
  phones?: string[];
};

type GsmLocation = { type: "Point"; coordinates: [number, number] };

type GsmTask = {
  account: string;
  category: "pick_up" | "drop_off" | "assignment";
  address: { raw_address: string; location?: GsmLocation };
  contact?: GsmContact;
  description: string;
  complete_after?: string;
  complete_before?: string;
  metafields?: Record<string, string>;
};

type GsmOrderPayload = {
  account: string;
  reference: string;
  external_id: string;
  orderer: GsmContact;
  tasks_data: GsmTask[];
  metafields: Record<string, string>;
};

export type GsmOrderInput = Order & {
  items?: OrderItem[] | null;
};

const NO_PICKUP_ADDRESS = "no shop pickup address";
const WORDPRESS_ORDER_PRICES_PRODUCT_NAME = "WordPress order prices";
const RETURN_TO_STORE_CODE = "RETURNSTORE";
const RETURN_TO_STORE_NOTICE = "❗Retur til butikk❗";
const DISCOUNTED_SUFFIX = " (DISCOUNTED)";
const RETURN_TO_RECYCLING_CODE = "RETURNREC";

const RETURN_LABELS_BY_CODE: Record<string, string> = {
  [RETURN_TO_STORE_CODE]: RETURN_TO_STORE_NOTICE,
  [RETURN_TO_RECYCLING_CODE]: "Retur til gjenvinningsstasjon",
};

function normalizePhone(value?: string | null) {
  const raw = (value ?? "").trim();
  if (!raw) return "";

  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D+/g, "");
  if (!digits) return "";

  return hasPlus ? `+${digits}` : digits;
}

function normalizePhones(...values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map((value) => normalizePhone(value)).filter((value) => value.length > 0)));
}

function buildAddressContact(
  name?: string | null,
  phone?: string | null,
): GsmContact | undefined {
  const normalizedName = name?.trim() || undefined;
  const phones = normalizePhones(phone);

  if (!normalizedName && phones.length === 0) {
    return undefined;
  }

  return {
    name: normalizedName,
    phones,
  };
}

function normalizePickupAddress(value?: string | null) {
  const normalized = value?.trim() ?? "";

  if (!normalized) {
    return "";
  }

  return normalized.toLocaleLowerCase() === NO_PICKUP_ADDRESS ? "" : normalized;
}

// Pins the task at an exact coordinate instead of leaving GSM to geocode
// `raw_address` on its own — the two are sent together so the driver still
// sees a readable address even where GSM's own geocoder would land somewhere
// else entirely (the original motivation: a correct address text arriving in
// the wrong city once GSM re-geocoded it).
function toGsmLocation(latitude?: number | null, longitude?: number | null): GsmLocation | undefined {
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return undefined;
  }

  return { type: "Point", coordinates: [longitude, latitude] };
}

// extraPickupContacts stores the full ExtraPickupInput[] the order was
// created/edited with, in the same order as extraPickupAddress — so a given
// pickup's coordinates (and, when it came from a saved warehouse address, its
// name/phone) live at the same array index, not matched by address text
// (which can repeat, e.g. two placeholder entries).
function getExtraPickupCoordinates(
  extraPickupContacts: unknown,
  index: number,
): {
  latitude: number | null;
  longitude: number | null;
  customPickupAddressName: string | null;
  customPickupAddressPhone: string | null;
} | null {
  if (!Array.isArray(extraPickupContacts)) {
    return null;
  }

  const entry = extraPickupContacts[index];

  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return null;
  }

  const record = entry as Record<string, unknown>;

  return {
    latitude: typeof record.latitude === "number" ? record.latitude : null,
    longitude: typeof record.longitude === "number" ? record.longitude : null,
    customPickupAddressName:
      typeof record.customPickupAddressName === "string" ? record.customPickupAddressName : null,
    customPickupAddressPhone:
      typeof record.customPickupAddressPhone === "string" ? record.customPickupAddressPhone : null,
  };
}

// Appends the saved warehouse's name and phone as their own description
// lines, only on the one task whose address actually came from a saved
// custom pickup/return address — never for a manually-typed address, and
// never shared onto any other task (each call gets its own copy of the base
// description, so this can't leak between pickup/delivery/return).
function appendWarehouseContactNote(
  description: string,
  name: string | null | undefined,
  phone: string | null | undefined,
) {
  const trimmedName = (name ?? "").trim();
  const normalizedPhone = normalizePhone(phone);

  const lines = [
    trimmedName ? `Hentested: ${trimmedName}` : null,
    normalizedPhone ? `Telefon lager: ${normalizedPhone}` : null,
  ].filter((value): value is string => value !== null);

  if (lines.length === 0) {
    return description;
  }

  return [description, lines.join("\n")].filter((value) => value.length > 0).join("\n\n");
}

function normalizeLiftForDescription(value?: string | null) {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "yes") return "Ja";
  if (normalized === "no") return "Nei";
  return "Nei";
}

function formatLiftForDescription(value?: string | null) {
  return normalizeLiftForDescription(value);
}

function buildLocationDetails(order: GsmOrderInput) {
  return [
    `Heis - ${formatLiftForDescription(order.lift)}`,
    order.floorNo?.trim() ? `Etasje - ${order.floorNo.trim()}` : null,
  ].filter((value): value is string => value !== null);
}

function getRawDataString(rawData: unknown, key: string) {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return null;
  }

  const record = rawData as Record<string, unknown>;
  const value = record[key];

  return typeof value === "string" ? value.trim() : null;
}

function getItemOptionCode(item: OrderItem) {
  return (
    item.optionCode?.trim() ||
    getRawDataString(item.rawData, "mappedOptionCode") ||
    getRawDataString(item.rawData, "code") ||
    ""
  ).toUpperCase();
}

function isWordpressOrderPriceItem(item: OrderItem) {
  return item.productName?.trim() === WORDPRESS_ORDER_PRICES_PRODUCT_NAME;
}

function isWordpressKmPriceItem(item: OrderItem) {
  if (!isWordpressOrderPriceItem(item)) {
    return false;
  }

  const label = (
    getRawDataString(item.rawData, "label") ||
    getRawDataString(item.rawData, "description") ||
    item.optionLabel ||
    item.optionCode ||
    ""
  ).trim().toLowerCase();

  return label === "km pris";
}

// Line keys the admin checked off ("Set to 0") in the calculator, per card.
// They live only on the saved product card snapshot — the order items just
// carry a 0 price, which can't be told apart from a genuinely free line.
function getNulledLineKeysByCardId(productCardsSnapshot: unknown) {
  const result = new Map<number, Set<string>>();

  if (!Array.isArray(productCardsSnapshot)) {
    return result;
  }

  for (const card of productCardsSnapshot) {
    if (!card || typeof card !== "object" || Array.isArray(card)) continue;
    const record = card as Record<string, unknown>;
    if (typeof record.cardId !== "number" || !Array.isArray(record.nulledLineKeysForCustomer)) continue;

    const keys = record.nulledLineKeysForCustomer.filter((key): key is string => typeof key === "string");
    if (keys.length > 0) {
      result.set(record.cardId, new Set(keys));
    }
  }

  return result;
}

function getGsmSummaryItems(items: OrderItem[], productCardsSnapshot: unknown) {
  const nulledLineKeysByCardId = getNulledLineKeysByCardId(productCardsSnapshot);

  const summaryItems = items.map((item) => {
    const returnLabel = RETURN_LABELS_BY_CODE[getItemOptionCode(item)];
    const lineKey = computeLineKey({ optionId: item.optionId, code: item.optionCode });
    const detailSuffix =
      lineKey !== null && nulledLineKeysByCardId.get(item.cardId)?.has(lineKey) ? DISCOUNTED_SUFFIX : undefined;

    if (!returnLabel) {
      return { ...item, detailSuffix };
    }

    return {
      ...item,
      detailSuffix,
      optionLabel: returnLabel,
      rawData: {
        ...(item.rawData && typeof item.rawData === "object" && !Array.isArray(item.rawData)
          ? (item.rawData as Record<string, unknown>)
          : {}),
        description: returnLabel,
        label: returnLabel,
      },
    };
  });

  const wordpressOrderPriceCardsWithVisibleRows = new Set<number>();

  for (const item of summaryItems) {
    if (
      isWordpressOrderPriceItem(item) &&
      item.itemType !== "PRODUCT_CARD" &&
      !isWordpressKmPriceItem(item)
    ) {
      wordpressOrderPriceCardsWithVisibleRows.add(item.cardId);
    }
  }

  return summaryItems.filter((item) => {
    if (!isWordpressOrderPriceItem(item)) {
      return true;
    }

    if (item.itemType === "PRODUCT_CARD") {
      return wordpressOrderPriceCardsWithVisibleRows.has(item.cardId);
    }

    return !isWordpressKmPriceItem(item);
  });
}

function hasReturnToRecycling(order: GsmOrderInput) {
  return order.items?.some(
    (item) => getItemOptionCode(item) === RETURN_TO_RECYCLING_CODE,
  ) ?? false;
}

function hasReturnToStore(order: GsmOrderInput) {
  return order.items?.some(
    (item) => getItemOptionCode(item) === RETURN_TO_STORE_CODE,
  ) ?? false;
}

function buildDriverInfo(order: GsmOrderInput) {
  const driverInfo = order.driverInfo?.trim() ?? "";

  if (!hasReturnToStore(order) || driverInfo.includes(RETURN_TO_STORE_NOTICE)) {
    return driverInfo;
  }

  return [driverInfo, RETURN_TO_STORE_NOTICE]
    .filter((value) => value.length > 0)
    .join("\n");
}

function buildDescription(order: GsmOrderInput) {
  const summaryGroups =
    order.items && order.items.length > 0
      ? buildOrderSummaryGroups(getGsmSummaryItems(order.items, order.productCardsSnapshot))
      : buildLegacyOrderSummaryGroups({
          productsSummary: order.productsSummary,
          deliveryTypeSummary: order.deliveryTypeSummary,
          servicesSummary: order.servicesSummary,
        });

  const summaryBlock = [formatOrderSummaryText(summaryGroups), ...buildLocationDetails(order)]
    .filter((value): value is string => !!value)
    .join("\n");
  return [summaryBlock, order.description?.trim(), order.customerComments?.trim(), order.statusNotes?.trim(), buildDriverInfo(order)]
    .filter((value): value is string => !!value)
    .join("\n\n");
}

function getTimeWindowIso(order: GsmOrderInput) {
  if (!order.deliveryDate) {
    return { complete_after: undefined, complete_before: undefined };
  }

  const date = order.deliveryDate.trim();
  const windowValue = (order.timeWindow ?? "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new GsmOrderValidationError(
      `Delivery date "${date}" is not a valid date. Set the delivery date on the order and try again.`,
    );
  }

  const match = windowValue.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);

  if (match) {
    const startMinutes = Number(match[1]) * 60 + Number(match[2]);
    const endMinutes = Number(match[3]) * 60 + Number(match[4]);
    const outOfRange = [match[1], match[3]].some((h) => Number(h) > 23) || [match[2], match[4]].some((m) => Number(m) > 59);

    if (outOfRange) {
      throw new GsmOrderValidationError(
        `Time window "${windowValue}" is not a valid time. Use HH:MM-HH:MM, e.g. 12:00-13:00.`,
      );
    }
    if (endMinutes <= startMinutes) {
      throw new GsmOrderValidationError(
        endMinutes === startMinutes
          ? `Time window "${windowValue}" starts and ends at the same time. GSM needs an end time after the start (e.g. 12:00-13:00). Fix the time window on the order and try again.`
          : `Time window "${windowValue}" ends before it starts. Fix the time window on the order and try again.`,
      );
    }
  }

  const start = match ? `${String(Number(match[1])).padStart(2, "0")}:${match[2]}:00` : "06:00:00";
  const end = match ? `${String(Number(match[3])).padStart(2, "0")}:${match[4]}:00` : "06:05:00";

  const afterDate = osloWallClockToDate(date, start);
  const beforeDate = osloWallClockToDate(date, end);

  if (Number.isNaN(afterDate.getTime()) || Number.isNaN(beforeDate.getTime())) {
    throw new GsmOrderValidationError(
      `Could not read delivery date "${date}" / time window "${windowValue}". Check both on the order.`,
    );
  }

  const completeAfter = afterDate.toISOString();
  const completeBefore = beforeDate.toISOString();

  return {
    complete_after: completeAfter,
    complete_before: completeBefore,
  };
}

function getRawDataCategory(rawData: unknown) {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return null;
  }

  const record = rawData as Record<string, unknown>;
  const category = record.category;

  return typeof category === "string" ? category.trim().toLowerCase() : null;
}

function getRawProductCardDeliveryType(item: OrderItem) {
  return getRawDataString(item.rawData, "deliveryType");
}

function matchesDeliveryType(value: string | null | undefined, matches: string[]) {
  const normalized = (value ?? "").trim().toLowerCase();

  if (!normalized) {
    return false;
  }

  return matches.some((match) => normalized === match || normalized.includes(match));
}

function itemMatchesDeliveryType(item: OrderItem, matches: string[]) {
  return (
    matchesDeliveryType(item.deliveryType, matches) ||
    matchesDeliveryType(getRawProductCardDeliveryType(item), matches) ||
    matchesDeliveryType(item.optionCode, matches) ||
    matchesDeliveryType(getRawDataString(item.rawData, "code"), matches) ||
    matchesDeliveryType(getRawDataString(item.rawData, "mappedOptionCode"), matches)
  );
}

function hasMontering(order: GsmOrderInput) {
  return (
    order.items?.some((item) =>
      item.itemType === "INSTALL_OPTION" ||
      getRawDataCategory(item.rawData) === "install",
    ) ?? false
  );
}

const RETURN_ONLY_DELIVERY_TYPES = ["returnin", "return_only", "kun retur", "return only"];

// A "Kun retur" product card: the driver collects the item at the customer,
// so the return point is where the trip actually ends.
function hasReturnOnlyCard(order: GsmOrderInput) {
  return (
    order.items?.some(
      (item) =>
        item.itemType === "PRODUCT_CARD" &&
        itemMatchesDeliveryType(item, RETURN_ONLY_DELIVERY_TYPES),
    ) ?? false
  );
}

// The GSM tasks at the customer's (delivery) address. Delivery products
// (innbæring, first step, …) are a drop-off, or an assignment when something
// is installed; a "Kun retur" product is a pick-up. An order mixing the two
// gets both tasks at that address: drop the new item off, pick the old one up.
function getDeliveryTaskCategories(order: GsmOrderInput): GsmTask["category"][] {
  const productCardItems = order.items?.filter(
    (item) => item.itemType === "PRODUCT_CARD",
  ) ?? [];

  const installs =
    hasMontering(order) ||
    productCardItems.some((item) =>
      itemMatchesDeliveryType(item, [
        "install_only",
        "kun installasjon/montering",
      ]),
    );
  const deliveryLeg: GsmTask["category"] = installs ? "assignment" : "drop_off";

  if (!hasReturnOnlyCard(order)) {
    return [deliveryLeg];
  }

  // Only cards with a known delivery type count as a delivery, so a card
  // missing one (e.g. a legacy import) doesn't invent an extra drop-off.
  const hasDeliveryCard = productCardItems.some(
    (item) =>
      Boolean(item.deliveryType?.trim() || getRawProductCardDeliveryType(item)?.trim()) &&
      !itemMatchesDeliveryType(item, RETURN_ONLY_DELIVERY_TYPES),
  );

  if (!hasDeliveryCard) {
    return [installs ? "assignment" : "pick_up"];
  }

  return [deliveryLeg, "pick_up"];
}

// The pickup stops that get a GSM pick-up task, with the exact raw_address
// each task is sent with. Numbered like the homepage order numbers them
// (0 = the first pickup, i + 1 = extraPickupAddress[i]), so a store pickup
// document ("Pickup N - …") can be put on its own stop's task — GSM returns
// tasks in any order, so they're matched by address
// (lib/integrations/gsm/receiptUploads.ts).
export function pickupStopAddresses(
  order: Pick<Order, "pickupAddress" | "extraPickupAddress">,
): Array<{ stop: number; address: string }> {
  const stops = [normalizePickupAddress(order.pickupAddress), ...(order.extraPickupAddress ?? []).map(normalizePickupAddress)];
  return stops.flatMap((address, stop) => (address ? [{ stop, address }] : []));
}

export function buildOrderPayload(order: GsmOrderInput): GsmOrderPayload {
  const account = process.env.GSM_ACCOUNT_URL;

  if (!account) {
    throw new Error("Missing GSM_ACCOUNT_URL");
  }

  const description = buildDescription(order) || "Delivery";
  const timeWindow = getTimeWindowIso(order);

  const customerContact: GsmContact = {
    name: order.customerName?.trim() || undefined,
    emails: order.email ? [order.email.trim()] : [],
    phones: normalizePhones(order.phone, order.phoneTwo),
  };

  const orderer: GsmContact = {
    name: order.customerLabel?.trim() || order.customerName?.trim() || undefined,
    emails: [],
    phones: normalizePhones(order.customPickupAddressPhone),
  };

  const metafields: Record<string, string> = {
    "app:signature": "Jeg bekrefter at jeg har mottatt riktig vare uten synlige feil eller skader.",
    "gsmtasks:cashersname": order.cashierName?.trim() || "-",
    "gsmtasks:cashersnumber": normalizePhone(order.cashierPhone) || "-",
    "app:name": order.driver?.trim() || "-",
    "app:driver2": order.secondDriver?.trim() || "-",
    "app:carnumber": order.licensePlate?.trim() || "-",
  };

  const makeTask = (
    category: GsmTask["category"],
    rawAddress: string,
    options: {
      contact?: GsmContact;
      metafields?: Record<string, string>;
      location?: GsmLocation;
      description?: string;
    } = {},
  ): GsmTask => ({
    account,
    category,
    address: options.location ? { raw_address: rawAddress, location: options.location } : { raw_address: rawAddress },
    contact: options.contact,
    description: options.description ?? description,
    metafields: options.metafields ?? metafields,
    ...timeWindow,
  });

  const tasks: GsmTask[] = [];
  const pickupAddress = normalizePickupAddress(order.pickupAddress);

  const pickupTaskDescription = filterImpreciseAddressNotesForTask(description, "pickupAddress");
  const deliveryTaskDescription = filterImpreciseAddressNotesForTask(description, "deliveryAddress");
  const returnTaskDescription = filterImpreciseAddressNotesForTask(description, "returnAddress");

  if (pickupAddress) {
    tasks.push(
      makeTask("pick_up", pickupAddress, {
        contact: buildAddressContact(order.customPickupAddressName, order.customPickupAddressPhone),
        location: toGsmLocation(order.pickupLatitude, order.pickupLongitude),
        description: appendWarehouseContactNote(pickupTaskDescription, order.customPickupAddressName, order.customPickupAddressPhone),
      }),
    );
  }

  for (const [index, address] of order.extraPickupAddress.entries()) {
    const value = normalizePickupAddress(address);
    if (value) {
      const coordinate = getExtraPickupCoordinates(order.extraPickupContacts, index);
      tasks.push(
        makeTask("pick_up", value, {
          contact: buildAddressContact(
            coordinate?.customPickupAddressName,
            coordinate?.customPickupAddressPhone,
          ),
          location: toGsmLocation(coordinate?.latitude, coordinate?.longitude),
          description: appendWarehouseContactNote(
            pickupTaskDescription,
            coordinate?.customPickupAddressName,
            coordinate?.customPickupAddressPhone,
          ),
        }),
      );
    }
  }

  if (order.deliveryAddress?.trim()) {
    const googleReviewQrUrl = process.env.GOOGLE_REVIEW_QR_URL?.trim();

    for (const deliveryCategory of getDeliveryTaskCategories(order)) {
      const deliveryMetafields =
        googleReviewQrUrl && deliveryCategory !== "pick_up"
          ? { ...metafields, "app:qr_link": googleReviewQrUrl }
          : metafields;

      tasks.push(
        makeTask(deliveryCategory, order.deliveryAddress.trim(), {
          contact: customerContact,
          metafields: deliveryMetafields,
          location: toGsmLocation(order.deliveryLatitude, order.deliveryLongitude),
          description: deliveryTaskDescription,
        }),
      );
    }
  }

  // A return to a recycling station is handled by the driver without a
  // separate GSM stop (the description still says "Retur til
  // gjenvinningsstasjon"), unless it is the order's only task. The order has
  // a single return address, so any return-to-store product keeps the task,
  // and so does any "Kun retur" product: that trip exists to bring the item
  // to the return point, even when other products on the order are innbæring.
  const skipRecyclingReturnTask =
    hasReturnToRecycling(order) &&
    !hasReturnToStore(order) &&
    !hasReturnOnlyCard(order) &&
    tasks.length > 0;

  if (order.returnAddress?.trim() && !skipRecyclingReturnTask) {
    tasks.push(
      makeTask("drop_off", order.returnAddress.trim(), {
        contact: buildAddressContact(order.customReturnAddressName, order.customReturnAddressPhone),
        location: toGsmLocation(order.returnLatitude, order.returnLongitude),
        description: appendWarehouseContactNote(returnTaskDescription, order.customReturnAddressName, order.customReturnAddressPhone),
      }),
    );
  }

  if (tasks.length === 0) {
    throw new GsmOrderValidationError(
      "The order has no pickup, delivery or return address, so there is nothing to send to GSM. Add an address and try again.",
    );
  }

  return {
    account,
    reference: order.orderNumber?.trim() ? `ID ${order.displayId} / ${order.orderNumber.trim()}` : `ID ${order.displayId}`,
    external_id: `order:${order.id}`,
    orderer,
    tasks_data: tasks,
    metafields,
  };
}
