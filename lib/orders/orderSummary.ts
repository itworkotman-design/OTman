import type { OrderItem } from "@prisma/client";

export type OrderSummaryGroup = {
  title: string;
  details: string[];
};

export type LegacyOrderSummarySource = {
  productsSummary?: string | null;
  deliveryTypeSummary?: string | null;
  servicesSummary?: string | null;
};

type OrderItemWithRawData = Pick<
  OrderItem,
  | "cardId"
  | "productName"
  | "deliveryType"
  | "itemType"
  | "optionCode"
  | "optionLabel"
  | "quantity"
>;

type OrderSummaryItem = OrderItemWithRawData & {
  rawData?: unknown;
  // Appended after the label + quantity, e.g. " (DISCOUNTED)".
  detailSuffix?: string;
};

function formatQuantity(quantity: number | null | undefined) {
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 1) {
    return "";
  }

  const rounded = Math.round(quantity * 100) / 100;
  return ` x${String(rounded)}`;
}

function getRawDataDescription(rawData: unknown) {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return "";
  }

  const candidate = rawData as {
    description?: unknown;
    label?: unknown;
    code?: unknown;
  };

  if (typeof candidate.description === "string" && candidate.description.trim()) {
    return candidate.description.trim();
  }

  if (typeof candidate.label === "string" && candidate.label.trim()) {
    return candidate.label.trim();
  }

  if (typeof candidate.code === "string" && candidate.code.trim()) {
    return candidate.code.trim();
  }

  return "";
}

function getOptionDetail(item: OrderSummaryItem) {
  const baseLabel =
    getRawDataDescription(item.rawData) ||
    item.optionLabel?.trim() ||
    item.optionCode?.trim() ||
    "";

  if (!baseLabel) {
    return "";
  }

  return `${baseLabel}${formatQuantity(item.quantity)}${item.detailSuffix ?? ""}`;
}

// The priced split of the card's own delivery (full-price unit + extra
// units): the card line already says which delivery and how many.
const DELIVERY_PRICE_SOURCES = new Set(["delivery_type_price", "white_goods_extra_unit"]);

function isDeliveryPriceLine(item: OrderSummaryItem) {
  const raw = item.rawData;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const source = (raw as { source?: unknown }).source;
  return typeof source === "string" && DELIVERY_PRICE_SOURCES.has(source);
}

// The card's full-price delivery line (not the white-goods extra units).
function isMainDeliveryPriceLine(item: OrderSummaryItem) {
  const raw = item.rawData;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  return (raw as { source?: unknown }).source === "delivery_type_price";
}

function getModelNumber(rawData: unknown): string | null {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return null;
  }
  const card = rawData as { modelNumber?: unknown };
  return typeof card.modelNumber === "string" && card.modelNumber.trim()
    ? card.modelNumber.trim()
    : null;
}

function getProductTitle(item: OrderSummaryItem | undefined) {
  const label = item?.productName?.trim() || "Product";
  const modelNumber = getModelNumber(item?.rawData);
  const titleWithModel = modelNumber ? `${label} - ${modelNumber}` : label;
  return `${titleWithModel}${formatQuantity(item?.quantity)}`;
}

function groupItemsByCard(items: OrderSummaryItem[]) {
  const grouped = new Map<number, OrderSummaryItem[]>();

  for (const item of items) {
    const current = grouped.get(item.cardId) ?? [];
    current.push(item);
    grouped.set(item.cardId, current);
  }

  return Array.from(grouped.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, cardItems]) => cardItems);
}

function splitSummary(value: string | null | undefined) {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function buildOrderSummaryGroups(
  items: OrderSummaryItem[],
): OrderSummaryGroup[] {
  return groupItemsByCard(items).map((cardItems) => {
    const productItem = cardItems.find((item) => item.itemType === "PRODUCT_CARD");
    const details: string[] = [];

    if (productItem?.deliveryType?.trim()) {
      // The priced delivery line itself is hidden below, so its marker
      // (e.g. " (DISCOUNTED)" in GSM) goes on the card's delivery line.
      const deliverySuffix =
        cardItems.find((item) => isMainDeliveryPriceLine(item) && item.detailSuffix)?.detailSuffix ?? "";
      details.push(
        `${productItem.deliveryType.trim()}${formatQuantity(productItem.quantity)}${deliverySuffix}`,
      );
    }

    for (const item of cardItems) {
      if (item.itemType === "PRODUCT_CARD") {
        continue;
      }
      if (productItem?.deliveryType?.trim() && isDeliveryPriceLine(item)) {
        continue;
      }

      const detail = getOptionDetail(item);

      if (detail) {
        details.push(detail);
      }
    }

    const seenDetails = new Set<string>();
    const uniqueDetails = details.filter((d) => {
      if (seenDetails.has(d)) return false;
      seenDetails.add(d);
      return true;
    });

    return {
      title: getProductTitle(productItem),
      details: uniqueDetails,
    };
  });
}

export function buildLegacyOrderSummaryGroups(
  source: LegacyOrderSummarySource,
): OrderSummaryGroup[] {
  const title = source.productsSummary?.trim() ?? "";
  const details = [
    source.deliveryTypeSummary?.trim() ?? "",
    ...splitSummary(source.servicesSummary),
  ].filter((detail) => detail.length > 0);

  if (!title && details.length === 0) {
    return [];
  }

  return [
    {
      title: title || "Product",
      details,
    },
  ];
}

export function formatOrderSummaryText(groups: OrderSummaryGroup[]) {
  if (groups.length === 0) {
    return "";
  }

  return groups
    .map((group) => {
      const lines = [group.title, ...group.details.map((detail) => `- ${detail}`)];
      return lines.join("\n");
    })
    .join("\n\n");
}
