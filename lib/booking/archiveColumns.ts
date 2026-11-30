import type {
  BookingArchiveViewMode,
  OrderRow,
} from "@/app/_components/Dahsboard/booking/archive/types";
import {
  ADD_TO_ORDER_FEE_CODE,
  EXTRA_WORK_FEE_CODE,
} from "@/lib/booking/pricing/hardcodedFees";
import { DEVIATION_FEE_OPTIONS } from "@/lib/booking/pricing/deviationFees";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/dateDisplay";
import {
  getAdjustedCustomerTotal,
  getAdjustedSubcontractorTotal,
  getPricingSnapshotCustomerTotal,
  getPricingSnapshotSubcontractorTotal,
} from "@/lib/orders/orderTotals";
import { getDriverDisplayLabel } from "@/lib/orders/driverNormalization";

export type BookingArchiveColumnId =
  | "displayId"
  | "status"
  | "mail"
  | "deliveryDate"
  | "timeWindow"
  | "customerLabel"
  | "orderNumber"
  | "customerName"
  | "phone"
  | "pickupAddress"
  | "extraPickupAddress"
  | "deliveryAddress"
  | "orderSummary"
  | "description"
  | "cashierName"
  | "cashierPhone"
  | "customerComments"
  | "driverInfo"
  | "subcontractor"
  | "createdAt"
  | "updatedAt"
  | "dnbDiscount"
  | "pricelist"
  | "priceExVat"
  | "priceSubcontractor"
  | "statusNotes"
  | "driver"
  | "createdBy";

export type BookingArchiveColumn = {
  id: BookingArchiveColumnId;
  label: string;
  exportHeader?: string;
  exportWidth?: number;
  getExportValue?: (row: OrderRow) => string | number | null;
};

// Historical orders may reference a pricelist the viewing user no longer has
// access to — the column exists purely to identify/filter such orders, never
// to grant access to the pricelist itself, so it's an opt-in addition on top
// of the static per-viewMode arrays rather than a default entry in them (see
// BookingArchiveColumnOptions below).
export type BookingArchiveColumnOptions = {
  includePricelist?: boolean;
};

const PRICELIST_COLUMN: BookingArchiveColumn = {
  id: "pricelist",
  label: "Pricelist",
  exportHeader: "Pricelist",
  exportWidth: 18,
  getExportValue: (row) => formatCell(row.priceListName),
};

const LEGACY_SUMMARY_COLUMN_IDS = new Set([
  "productsSummary",
  "deliveryTypeSummary",
  "servicesSummary",
]);

function formatCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  if (typeof value === "number") return String(value);
  if (!value.trim()) return "-";
  return value;
}

function formatMoney(value: number | null | undefined): number | null {
  return typeof value === "number" ? value : null;
}

function formatDnbDiscount(value: number | null): string {
  return typeof value === "number" && value > 0 ? `20% - NOK ${value}` : "-";
}

const PROTECTED_CANCELLED_TOTAL_CODES = new Set([
  EXTRA_WORK_FEE_CODE,
  ADD_TO_ORDER_FEE_CODE,
  ...DEVIATION_FEE_OPTIONS.map((option) => option.code),
]);

function getProtectedCancelledCustomerTotal(
  row: Pick<OrderRow, "calculatorItems">,
): number {
  const total = row.calculatorItems.reduce((sum, item) => {
    if (!PROTECTED_CANCELLED_TOTAL_CODES.has(item.optionCode)) {
      return sum;
    }

    const lineCents = item.customerPriceCents ?? 0;
    const quantity = item.quantity > 0 ? item.quantity : 1;
    return sum + (lineCents * quantity) / 100;
  }, 0);

  return Math.round((total + Number.EPSILON) * 100) / 100;
}

function getProtectedCancelledSubcontractorTotal(
  row: Pick<OrderRow, "calculatorItems">,
): number {
  const total = row.calculatorItems.reduce((sum, item) => {
    if (!PROTECTED_CANCELLED_TOTAL_CODES.has(item.optionCode)) {
      return sum;
    }

    const lineCents = item.subcontractorPriceCents ?? 0;
    const quantity = item.quantity > 0 ? item.quantity : 1;
    return sum + (lineCents * quantity) / 100;
  }, 0);

  return Math.round((total + Number.EPSILON) * 100) / 100;
}

type CustomerTotalRow = Pick<OrderRow, "status" | "priceExVat" | "pricingSnapshot" | "rabatt" | "leggTil" | "calculatorItems" | "websiteOrderKind">;

// The "Price ex. VAT" column, selection sum and export. Every order —
// homepage (WHITE_GOODS) ones included — stores its total ex. VAT.
export function getEffectiveArchiveCustomerTotal(row: CustomerTotalRow): number {
  return getStoredArchiveCustomerTotal(row);
}

function getStoredArchiveCustomerTotal(row: CustomerTotalRow): number {
  const snapshotTotal = getPricingSnapshotCustomerTotal(row.pricingSnapshot);
  if (snapshotTotal !== null) {
    return snapshotTotal;
  }

  if (row.status === "cancelled" && !row.rabatt.trim()) {
    return getProtectedCancelledCustomerTotal(row);
  }

  const roundedTotal = getAdjustedCustomerTotal({
    subtotal: row.priceExVat,
    rabatt: row.rabatt,
    leggTil: row.leggTil,
  });

  if (row.status !== "cancelled") {
    return roundedTotal;
  }

  return Math.max(roundedTotal, getProtectedCancelledCustomerTotal(row));
}

export function getDnbDiscountArchiveAmount(row: Pick<OrderRow, "dnbDiscount" | "priceExVat" | "pricingSnapshot" | "rabatt" | "leggTil">): number | null {
  if (!row.dnbDiscount) {
    return null;
  }

  const snapshot = row.pricingSnapshot && typeof row.pricingSnapshot === "object" && !Array.isArray(row.pricingSnapshot)
    ? row.pricingSnapshot as { customer?: { totalExVat?: unknown } }
    : null;
  const snapshotTotal = snapshot?.customer?.totalExVat;

  if (typeof snapshotTotal === "number" && Number.isFinite(snapshotTotal) && snapshotTotal > 0) {
    return Math.round(snapshotTotal / 4);
  }

  const adjustedTotal = getAdjustedCustomerTotal({
    subtotal: row.priceExVat,
    rabatt: row.rabatt,
    leggTil: row.leggTil,
  });
  return adjustedTotal > 0 ? Math.round(adjustedTotal / 4) : null;
}

export function getEffectiveArchiveSubcontractorTotal(
  row: Pick<OrderRow, "status" | "priceSubcontractor" | "pricingSnapshot" | "subcontractorMinus" | "subcontractorPlus" | "calculatorItems">,
): number {
  const snapshotTotal = getPricingSnapshotSubcontractorTotal(row.pricingSnapshot);
  if (snapshotTotal !== null) {
    return snapshotTotal;
  }

  if (row.status === "cancelled" && !row.subcontractorMinus.trim()) {
    return getProtectedCancelledSubcontractorTotal(row);
  }

  const roundedTotal = getAdjustedSubcontractorTotal({
    subtotal: row.priceSubcontractor,
    subcontractorMinus: row.subcontractorMinus,
    subcontractorPlus: row.subcontractorPlus,
  });

  if (row.status !== "cancelled") {
    return roundedTotal;
  }

  return Math.max(roundedTotal, getProtectedCancelledSubcontractorTotal(row));
}

// Selection summaries must key off viewMode, not just pull priceExVat off the
// row — subcontractors are shown their own (priceSubcontractor-derived) total
// in the table, and the selection sum has to match or it leaks the customer price.
export function getSelectedArchiveOrdersPriceTotal(
  orders: Array<
    Pick<OrderRow, "id" | "status" | "priceExVat" | "priceSubcontractor" | "pricingSnapshot" | "rabatt" | "leggTil" | "subcontractorMinus" | "subcontractorPlus" | "calculatorItems" | "websiteOrderKind">
  >,
  selectedOrderIds: string[],
  viewMode: BookingArchiveViewMode,
): number {
  const selectedIdSet = new Set(selectedOrderIds);
  const getTotal =
    viewMode === "SUBCONTRACTOR"
      ? getEffectiveArchiveSubcontractorTotal
      : getEffectiveArchiveCustomerTotal;

  return orders.reduce((sum, order) => {
    if (!selectedIdSet.has(order.id)) return sum;
    return sum + getTotal(order);
  }, 0);
}

const adminColumns: BookingArchiveColumn[] = [
  {
    id: "displayId",
    label: "ID",
    exportHeader: "ID",
    exportWidth: 12,
    getExportValue: (row) => formatCell(row.displayId),
  },
  {
    id: "status",
    label: "Status",
    exportHeader: "Status",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.status),
  },
  {
    id: "mail",
    label: "Alerts",
  },
  {
    id: "deliveryDate",
    label: "Delivery date",
    exportHeader: "Delivery date",
    exportWidth: 16,
    getExportValue: (row) => formatDisplayDate(row.deliveryDate),
  },
  {
    id: "timeWindow",
    label: "Time window",
    exportHeader: "Time window",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.timeWindow),
  },
  {
    id: "createdBy",
    label: "Store",
    exportHeader: "Store",
    exportWidth: 20,
    getExportValue: (row) => formatCell(row.createdBy),
  },
  {
    id: "customerLabel",
    label: "Customer name",
    exportHeader: "Customer name",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.customerName),
  },
  {
    id: "orderNumber",
    label: "Order no.",
    exportHeader: "Order no.",
    exportWidth: 14,
    getExportValue: (row) => formatCell(row.orderNumber),
  },
  {
    id: "phone",
    label: "Phone",
    exportHeader: "Phone",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.phone),
  },
  {
    id: "pickupAddress",
    label: "Pickup address",
    exportHeader: "Pickup address",
    exportWidth: 28,
    getExportValue: (row) => formatCell(row.pickupAddress),
  },
  {
    id: "extraPickupAddress",
    label: "Extra pickup",
    exportHeader: "Extra pickup",
    exportWidth: 28,
    getExportValue: (row) =>
      row.extraPickupAddress.length > 0 ? row.extraPickupAddress.join(", ") : "-",
  },
  {
    id: "deliveryAddress",
    label: "Delivery address",
    exportHeader: "Delivery address",
    exportWidth: 28,
    getExportValue: (row) => formatCell(row.deliveryAddress),
  },
  {
    id: "orderSummary",
    label: "Products",
    exportHeader: "Products",
    exportWidth: 40,
    getExportValue: (row) => formatCell(row.orderSummaryText),
  },
  {
    id: "description",
    label: "Description",
    exportHeader: "Description",
    exportWidth: 22,
    getExportValue: (row) => formatCell(row.description),
  },
  {
    id: "cashierName",
    label: "Cashier name",
    exportHeader: "Cashier name",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.cashierName),
  },
  {
    id: "cashierPhone",
    label: "Cashier phone",
    exportHeader: "Cashier phone",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.cashierPhone),
  },
  {
    id: "customerComments",
    label: "Customer notes",
    exportHeader: "Customer notes",
    exportWidth: 26,
    getExportValue: (row) => formatCell(row.customerComments),
  },
  {
    id: "driverInfo",
    label: "Driver info",
    exportHeader: "Driver info",
    exportWidth: 20,
    getExportValue: (row) => formatCell(row.driverInfo),
  },
  {
    id: "subcontractor",
    label: "Partner",
    exportHeader: "Partner",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.subcontractor),
  },
  {
    id: "driver",
    label: "Drivers",
    exportHeader: "Drivers",
    exportWidth: 18,
    getExportValue: (row) => getDriverDisplayLabel(row.driver),
  },
  {
    id: "createdAt",
    label: "Created at",
    exportHeader: "Created at",
    exportWidth: 20,
    getExportValue: (row) => formatDisplayDateTime(row.createdAt),
  },
  {
    id: "updatedAt",
    label: "Last edited",
    exportHeader: "Last edited",
    exportWidth: 24,
    getExportValue: (row) =>
      row.lastEditedBy
        ? `${formatDisplayDateTime(row.updatedAt)} (${row.lastEditedBy})`
        : "-",
  },
  {
    id: "dnbDiscount",
    label: "DNB discount",
    exportHeader: "DNB discount",
    exportWidth: 18,
    getExportValue: (row) => formatDnbDiscount(getDnbDiscountArchiveAmount(row)),
  },
  PRICELIST_COLUMN,
  {
    id: "priceExVat",
    label: "Price ex. VAT",
    exportHeader: "Price ex. VAT",
    exportWidth: 16,
    getExportValue: (row) => formatMoney(getEffectiveArchiveCustomerTotal(row)),
  },
  {
    id: "priceSubcontractor",
    label: "Partner price",
    exportHeader: "Partner price",
    exportWidth: 18,
    getExportValue: (row) => formatMoney(getEffectiveArchiveSubcontractorTotal(row)),
  },
];

const subcontractorColumns: BookingArchiveColumn[] = [
  {
    id: "displayId",
    label: "ID",
    exportHeader: "ID",
    exportWidth: 12,
    getExportValue: (row) => formatCell(row.displayId),
  },
  {
    id: "status",
    label: "Status",
    exportHeader: "Status",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.status),
  },
  {
    id: "deliveryDate",
    label: "Delivery date",
    exportHeader: "Delivery date",
    exportWidth: 16,
    getExportValue: (row) => formatDisplayDate(row.deliveryDate),
  },
  {
    id: "timeWindow",
    label: "Time window",
    exportHeader: "Time window",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.timeWindow),
  },
  {
    id: "customerName",
    label: "Customer name",
    exportHeader: "Customer name",
    exportWidth: 20,
    getExportValue: (row) => formatCell(row.customerName),
  },
  {
    id: "orderNumber",
    label: "Order no.",
    exportHeader: "Order no.",
    exportWidth: 14,
    getExportValue: (row) => formatCell(row.orderNumber),
  },
  {
    id: "pickupAddress",
    label: "Pickup address",
    exportHeader: "Pickup address",
    exportWidth: 28,
    getExportValue: (row) => formatCell(row.pickupAddress),
  },
  {
    id: "extraPickupAddress",
    label: "Extra pickup",
    exportHeader: "Extra pickup",
    exportWidth: 28,
    getExportValue: (row) =>
      row.extraPickupAddress.length > 0 ? row.extraPickupAddress.join(", ") : "-",
  },
  {
    id: "deliveryAddress",
    label: "Delivery address",
    exportHeader: "Delivery address",
    exportWidth: 28,
    getExportValue: (row) => formatCell(row.deliveryAddress),
  },
  {
    id: "orderSummary",
    label: "Products",
    exportHeader: "Products",
    exportWidth: 40,
    getExportValue: (row) => formatCell(row.orderSummaryText),
  },
  {
    id: "description",
    label: "Description",
    exportHeader: "Description",
    exportWidth: 22,
    getExportValue: (row) => formatCell(row.description),
  },
  {
    id: "cashierName",
    label: "Cashier name",
    exportHeader: "Cashier name",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.cashierName),
  },
  {
    id: "cashierPhone",
    label: "Cashier phone",
    exportHeader: "Cashier phone",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.cashierPhone),
  },
  {
    id: "customerComments",
    label: "Customer notes",
    exportHeader: "Customer notes",
    exportWidth: 26,
    getExportValue: (row) => formatCell(row.customerComments),
  },
  {
    id: "driver",
    label: "Drivers",
    exportHeader: "Drivers",
    exportWidth: 18,
    getExportValue: (row) => getDriverDisplayLabel(row.driver),
  },
  {
    id: "createdBy",
    label: "Store",
    exportHeader: "Store",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.createdBy),
  },
  {
    id: "createdAt",
    label: "Created at",
    exportHeader: "Created at",
    exportWidth: 20,
    getExportValue: (row) => formatDisplayDateTime(row.createdAt),
  },
  PRICELIST_COLUMN,
  {
    id: "priceSubcontractor",
    label: "Partner price",
    exportHeader: "Partner price",
    exportWidth: 18,
    getExportValue: (row) => formatMoney(getEffectiveArchiveSubcontractorTotal(row)),
  },
];

const orderCreatorColumns: BookingArchiveColumn[] = [
  {
    id: "displayId",
    label: "ID",
    exportHeader: "ID",
    exportWidth: 12,
    getExportValue: (row) => formatCell(row.displayId),
  },
  {
    id: "status",
    label: "Status",
    exportHeader: "Status",
    exportWidth: 16,
    getExportValue: (row) => formatCell(row.status),
  },
  {
    id: "mail",
    label: "Alerts",
  },
  {
    id: "statusNotes",
    label: "Status notes",
    exportHeader: "Status notes",
    exportWidth: 24,
    getExportValue: (row) => formatCell(row.statusNotes),
  },
  {
    id: "orderNumber",
    label: "Order no.",
    exportHeader: "Order no.",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.orderNumber),
  },
  {
    id: "description",
    label: "Description",
    exportHeader: "Description",
    exportWidth: 22,
    getExportValue: (row) => formatCell(row.description),
  },
  {
    id: "customerName",
    label: "Customer name",
    exportHeader: "Customer name",
    exportWidth: 20,
    getExportValue: (row) => formatCell(row.customerName),
  },
  {
    id: "phone",
    label: "Phone",
    exportHeader: "Phone",
    exportWidth: 18,
    getExportValue: (row) => formatCell(row.phone),
  },
  {
    id: "deliveryDate",
    label: "Delivery date",
    exportHeader: "Delivery date",
    exportWidth: 16,
    getExportValue: (row) => formatDisplayDate(row.deliveryDate),
  },
  PRICELIST_COLUMN,
  {
    id: "priceExVat",
    label: "Price ex. VAT",
    exportHeader: "Price ex. VAT",
    exportWidth: 16,
    getExportValue: (row) => formatMoney(getEffectiveArchiveCustomerTotal(row)),
  },
];

export const BOOKING_ARCHIVE_COLUMNS: Record<
  BookingArchiveViewMode,
  BookingArchiveColumn[]
> = {
  ADMIN: adminColumns,
  SUBCONTRACTOR: subcontractorColumns,
  ORDER_CREATOR: orderCreatorColumns,
};

// Categories for the "Hide columns" modal. A Record over every column id so a
// new column fails typecheck until it's given a category.
export const BOOKING_ARCHIVE_COLUMN_CATEGORIES = [
  "Order",
  "Date & time",
  "Customer",
  "Addresses",
  "Store",
  "Partner & driver",
  "Price",
  "History",
] as const;

export type BookingArchiveColumnCategory =
  (typeof BOOKING_ARCHIVE_COLUMN_CATEGORIES)[number];

const COLUMN_CATEGORY: Record<BookingArchiveColumnId, BookingArchiveColumnCategory> = {
  displayId: "Order",
  status: "Order",
  mail: "Order",
  statusNotes: "Order",
  orderNumber: "Order",
  orderSummary: "Order",
  description: "Order",
  deliveryDate: "Date & time",
  timeWindow: "Date & time",
  customerLabel: "Customer",
  customerName: "Customer",
  phone: "Customer",
  customerComments: "Customer",
  pickupAddress: "Addresses",
  extraPickupAddress: "Addresses",
  deliveryAddress: "Addresses",
  createdBy: "Store",
  cashierName: "Store",
  cashierPhone: "Store",
  driverInfo: "Partner & driver",
  subcontractor: "Partner & driver",
  driver: "Partner & driver",
  dnbDiscount: "Price",
  pricelist: "Price",
  priceExVat: "Price",
  priceSubcontractor: "Price",
  createdAt: "History",
  updatedAt: "History",
};

export type BookingArchiveColumnGroup = {
  category: BookingArchiveColumnCategory;
  columns: BookingArchiveColumn[];
};

export function groupBookingArchiveColumns(
  columns: BookingArchiveColumn[],
): BookingArchiveColumnGroup[] {
  return BOOKING_ARCHIVE_COLUMN_CATEGORIES.map((category) => ({
    category,
    columns: columns.filter((column) => COLUMN_CATEGORY[column.id] === category),
  })).filter((group) => group.columns.length > 0);
}

export function getBookingArchiveColumns(
  viewMode: BookingArchiveViewMode,
  options?: BookingArchiveColumnOptions,
): BookingArchiveColumn[] {
  const columns = BOOKING_ARCHIVE_COLUMNS[viewMode];
  return options?.includePricelist
    ? columns
    : columns.filter((column) => column.id !== "pricelist");
}

export function getDefaultVisibleBookingArchiveColumns(
  viewMode: BookingArchiveViewMode,
  options?: BookingArchiveColumnOptions,
): BookingArchiveColumnId[] {
  return getBookingArchiveColumns(viewMode, options).map((column) => column.id);
}

// Website orders have no associated store/cashier and never use the DNB
// discount, so those admin-default columns are just noise on that page.
// orderNumber stays: it holds the order number the customer was given (the
// order id, displayId; older orders a random code) and quotes when they get in touch.
const WEBSITE_ORDERS_HIDDEN_COLUMN_IDS = new Set<BookingArchiveColumnId>([
  "createdBy",
  "cashierName",
  "cashierPhone",
  "dnbDiscount",
]);

export function getWebsiteOrdersColumns(): BookingArchiveColumn[] {
  return getBookingArchiveColumns("ADMIN").filter(
    (column) => !WEBSITE_ORDERS_HIDDEN_COLUMN_IDS.has(column.id),
  );
}

export function getWebsiteOrdersVisibleColumns(): BookingArchiveColumnId[] {
  return getWebsiteOrdersColumns().map((column) => column.id);
}

// Same migrations as the admin archive, then narrowed to the website set so a
// saved layout can never bring a store/cashier/DNB column back.
export function sanitizeWebsiteOrdersVisibleColumns(
  columnIds: string[],
): BookingArchiveColumnId[] {
  const defaults = getWebsiteOrdersVisibleColumns();
  const allowed = new Set(defaults);
  const usable = columnIds.filter((columnId) =>
    allowed.has(columnId as BookingArchiveColumnId),
  );
  if (usable.length === 0) return defaults;

  return sanitizeVisibleBookingArchiveColumns("ADMIN", usable).filter(
    (columnId) => allowed.has(columnId),
  );
}

export function getWebsiteOrdersVisibilityStorageKey(): string {
  return "booking-archive-visible-columns:WEBSITE_ORDERS";
}

export function sanitizeVisibleBookingArchiveColumns(
  viewMode: BookingArchiveViewMode,
  columnIds: string[],
  options?: BookingArchiveColumnOptions,
): BookingArchiveColumnId[] {
  const normalizedColumnIds = columnIds.map((columnId) =>
    viewMode === "ADMIN" && columnId === "customerName" ? "createdBy" : columnId,
  );
  const defaultColumnIds = getDefaultVisibleBookingArchiveColumns(viewMode, options);
  const validColumnIds = new Set(defaultColumnIds);
  const sanitized = new Set(
    normalizedColumnIds.filter((columnId): columnId is BookingArchiveColumnId =>
      validColumnIds.has(columnId as BookingArchiveColumnId),
    ),
  );

  const shouldForceOrderSummary =
    viewMode === "ADMIN" || viewMode === "SUBCONTRACTOR";

  const hadLegacySummaryColumn = normalizedColumnIds.some((columnId) =>
    LEGACY_SUMMARY_COLUMN_IDS.has(columnId),
  );

  if (shouldForceOrderSummary && hadLegacySummaryColumn) {
    sanitized.add("orderSummary");
  }

  if (
    viewMode === "ADMIN" &&
    sanitized.has("priceSubcontractor") &&
    !sanitized.has("priceExVat")
  ) {
    sanitized.add("priceExVat");
  }

  if (sanitized.size > 0) {
    return defaultColumnIds.filter((columnId) => sanitized.has(columnId));
  }

  return defaultColumnIds;
}

export function getBookingArchiveExportColumns(
  viewMode: BookingArchiveViewMode,
  visibleColumnIds: string[],
  options?: BookingArchiveColumnOptions,
): BookingArchiveColumn[] {
  const visibleSet = new Set(
    sanitizeVisibleBookingArchiveColumns(viewMode, visibleColumnIds, options),
  );

  return getBookingArchiveColumns(viewMode, options).filter(
    (column) => !!column.exportHeader && visibleSet.has(column.id),
  );
}

export function getBookingArchiveVisibilityStorageKey(
  viewMode: BookingArchiveViewMode,
): string {
  // v2 = layouts saved before the Drivers column existed; bumping the key
  // makes the new column show up instead of staying hidden by an old layout.
  return viewMode === "ORDER_CREATOR"
    ? `booking-archive-visible-columns:${viewMode}`
    : `booking-archive-visible-columns:${viewMode}:v2`;
}
