"use client";

import { useRef } from "react";
import type {
  BookingArchiveViewMode,
  OrderRow,
} from "@/app/_components/Dahsboard/booking/archive/types";
import {
  getBookingArchiveColumns,
  getDefaultVisibleBookingArchiveColumns,
  getDnbDiscountArchiveAmount,
  getEffectiveArchiveCustomerTotal,
  getEffectiveArchiveSubcontractorTotal,
  sanitizeVisibleBookingArchiveColumns,
  type BookingArchiveColumnId,
} from "@/lib/booking/archiveColumns";
import {
  getOrderStatusLabel,
  getOrderStatusStyle,
  getPaymentStatusPresentation,
  isClosedOrderStatus,
} from "@/lib/orders/statusPresentation";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/dateDisplay";
import { getDriverDisplayLabel } from "@/lib/orders/driverNormalization";
import {
  bookingStatusText,
  bookingText,
  type BookingUiLocale,
} from "@/lib/booking/bookingUiText";
import SharedCopyButton from "@/app/_components/utils/CopyButton";

type BookingArchiveTableProps = {
  orders: OrderRow[];
  viewMode: BookingArchiveViewMode;
  onRowClick: (orderId: string) => void;
  onAlertClick: (order: OrderRow) => void;
  selectable?: boolean;
  selectedOrderIds?: string[];
  onToggleOrder?: (orderId: string) => void;
  onToggleAllVisible?: () => void;
  visibleColumnIds?: BookingArchiveColumnId[];
  showPricelistColumn?: boolean;
  locale?: BookingUiLocale;
};

const SELECT_COLUMN_WIDTH = 48;
const ARCHIVE_SCROLLBAR_CLASS =
  "[scrollbar-color:var(--logoblue)_#e5e7eb20] [&::-webkit-scrollbar]:h-3 [&::-webkit-scrollbar-track]:bg-slate-200 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-logoblue";

const COLUMN_WIDTHS: Record<BookingArchiveColumnId, number> = {
  displayId: 80,
  status: 100,
  mail: 60,
  deliveryDate: 120,
  timeWindow: 100,
  customerLabel: 140,
  orderNumber: 140,
  customerName: 180,
  phone: 140,
  pickupAddress: 260,
  extraPickupAddress: 220,
  deliveryAddress: 220,
  orderSummary: 340,
  description: 220,
  cashierName: 120,
  cashierPhone: 120,
  customerComments: 160,
  driverInfo: 180,
  subcontractor: 180,
  createdAt: 120,
  updatedAt: 230,
  dnbDiscount: 170,
  pricelist: 160,
  priceExVat: 100,
  priceSubcontractor: 120,
  statusNotes: 220,
  driver: 180,
  createdBy: 180,
};

function formatCell(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "-";
  if (typeof value === "number") return String(value);
  if (!value.trim()) return "-";
  return value;
}

function formatMoney(value: number | null | undefined) {
  if (typeof value !== "number") return "-";
  return `NOK ${value}`;
}

function formatDnbDiscount(value: number | null) {
  return typeof value === "number" && value > 0 ? `20% - NOK ${value}` : "-";
}

// The status pill, and under it a homepage order's payment badge (Pending / Paid / Refund pending).
function formatStatusCell(
  value: string | null | undefined,
  locale: BookingUiLocale,
  paymentStatus?: string | null,
) {
  const cell = formatCell(getOrderStatusLabel(value));
  if (cell === "-") return cell;
  const normalizedStatus = getOrderStatusLabel(value);
  const label = bookingStatusText(locale, normalizedStatus);
  // Cancelled or declined: the status says what happened to the money.
  const payment = isClosedOrderStatus(value) ? null : getPaymentStatusPresentation(paymentStatus, locale);

  const status = (
    <span
      className="inline-block rounded px-2 py-0.5 text-xs font-semibold text-weird-landscape padding-weird-landscape"
      style={getOrderStatusStyle(value)}
      title={normalizedStatus}
    >
      {label}
    </span>
  );
  if (!payment) return status;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      {status}
      <span className="inline-block rounded px-2 py-0.5 text-[11px] font-semibold" style={payment.style}>
        {payment.label}
      </span>
    </span>
  );
}

function renderOrderSummary(
  groups: OrderRow["orderSummaryGroups"],
  fallbackText: string,
) {
  if (groups.length === 0) {
    return formatCell(fallbackText);
  }

  return (
    <div className="space-y-3">
      {groups.map((group, index) => (
        <div key={`${group.title}-${index}`} className="space-y-1">
          <div className="font-semibold text-logoblue">{group.title}</div>
          {group.details.length > 0 ? (
            <div className="space-y-1 pl-3 text-xs font-medium text-textColorThird">
              {group.details.map((detail, detailIndex) => (
                <div key={`${detail}-${detailIndex}`}>- {detail}</div>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

// Wraps any td content so it scrolls vertically if it exceeds 100px,
// while the row itself stays at natural height determined by the tallest cell.
function Cell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`max-h-[100] overflow-y-auto wrap-break-word ${className}`}>
      {children}
    </div>
  );
}

function CopyButton({
  value,
  dataAttribute = "data-id-cell",
  ariaLabel = "Copy ID",
}: {
  value: string | number | null | undefined;
  dataAttribute?: string;
  ariaLabel?: string;
}) {
  return <SharedCopyButton value={value} dataAttribute={dataAttribute} ariaLabel={ariaLabel} />;
}

function formatMarkerTime(value: string | null | undefined) {
  if (!value) return "";
  return new Date(value).toLocaleString("nb-NO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

const SMS_STATUS_LABELS = {
  SENT: "SMS sent, waiting for delivery",
  DELIVERED: "SMS delivered",
  FAILED: "SMS failed",
} as const;

// SMS half of the marker strip: blue once delivered, grey while still on its
// way, red when it failed (the only state that needs attention).
const SMS_STATUS_STRIP_COLORS = {
  SENT: "bg-slate-400",
  DELIVERED: "bg-blue-500",
  FAILED: "bg-red-500",
} as const;

// One third of the GSM / prepare email / SMS tab. Uses an instant CSS tooltip
// instead of the native `title`: on an 8px-tall target the browser's delayed
// title tooltip practically never appears before the pointer moves off.
function MarkerSegment({
  position,
  label,
  colorClass,
}: {
  position: "left" | "middle" | "right";
  label: string;
  colorClass: string;
}) {
  if (!label) return <span className="h-full w-1/3" />;

  const corners = position === "left" ? "rounded-tl-md" : position === "right" ? "rounded-tr-md" : "";

  return (
    <span
      role="img"
      aria-label={label}
      className={`group relative h-full w-1/3 ${corners} ${colorClass}`}
    >
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-lg group-hover:block">
        {label}
      </span>
    </span>
  );
}

function AlertCell({
  order,
  onAlertClick,
  openLabel,
  t,
}: {
  order: OrderRow;
  onAlertClick: (order: OrderRow) => void;
  openLabel: string;
  t: (text: string) => string;
}) {
  const gsmTooltip = [t("Sent to GSM"), formatMarkerTime(order.gsmSentAt)].filter(Boolean).join(" ");
  const prepareTooltip = [t("Prepare email sent"), formatMarkerTime(order.prepareEmailSentAt)].filter(Boolean).join(" ");
  const smsTooltip = order.smsStatus
    ? [
        t(SMS_STATUS_LABELS[order.smsStatus]),
        formatMarkerTime(order.smsAt),
        (order.smsCount ?? 0) > 1 ? `(${order.smsCount} SMS)` : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "";

  const hasMailAlert =
    order.needsEmailAttention || order.unreadInboundEmailCount > 0;
  const hasNotificationAlert =
    order.needsNotificationAttention || order.unreadNotificationCount > 0;

  const hasMarkers = Boolean(order.gsmSentAt || order.prepareEmailSentAt || order.smsStatus);

  // With the GSM/prepare/SMS tab on top, the button's top corners go square so the
  // tab (rounded top) and button (rounded bottom) read as one connected shape.
  let buttonClassName = `relative flex h-10 w-full items-center justify-center overflow-hidden ${
    hasMarkers ? "rounded-b-md" : "rounded-md"
  } border text-[11px] font-semibold transition height-weird-landscape text-weird-landscape`;

  if (hasMailAlert && hasNotificationAlert) {
    buttonClassName +=
      " border-amber-300 bg-white shadow-[0_0_12px_rgba(245,158,11,0.35)]";
  } else if (hasMailAlert) {
    buttonClassName +=
      " border-logoblue bg-logoblue text-white shadow-[0_0_12px_rgba(37,99,235,0.35)]";
  } else if (hasNotificationAlert) {
    buttonClassName +=
      " border-amber-400 bg-amber-300 text-amber-950 shadow-[0_0_12px_rgba(245,158,11,0.35)]";
  } else {
    buttonClassName += " border-black/10 bg-white text-textColorThird";
  }

  return (
    <td
      data-alert-cell="true"
      // With the GSM/prepare/SMS tab, pt-4 = 8px for the tab + the usual 8px of
      // padding above it.
      className={`w-[60] min-w-[60] border-r border-black/3 px-2 pb-2 text-center ${hasMarkers ? "pt-4" : "pt-2"}`}
    >
      {/* The wrapper anchors the tab to the button itself: the cell is
          vertically centred in taller rows, so anchoring to the cell would
          leave a gap. */}
      <div className="relative">
        {/* Tab sitting directly on top of the button (bottom-full), as wide as
            the button, 8px tall (fits the cell's py-2 padding) with the button's
            rounded-md top corners. Split in thirds: GSM (green) on the left,
            prepare email sent to the store/pickup (violet) in the middle,
            latest SMS on the right coloured by its status, each shown only
            when it applies. */}
        {hasMarkers ? (
          <span className="absolute bottom-full left-0 right-0 flex h-2">
            <MarkerSegment position="left" label={order.gsmSentAt ? gsmTooltip : ""} colorClass="bg-green-500" />
            <MarkerSegment
              position="middle"
              label={order.prepareEmailSentAt ? prepareTooltip : ""}
              colorClass="bg-violet-500"
            />
            <MarkerSegment
              position="right"
              label={order.smsStatus ? smsTooltip : ""}
              colorClass={order.smsStatus ? SMS_STATUS_STRIP_COLORS[order.smsStatus] : ""}
            />
          </span>
        ) : null}
        <button
          type="button"
          className={buttonClassName}
          onClick={(event) => {
            event.stopPropagation();
            onAlertClick(order);
          }}
          aria-label={`Open alert center for order ${order.displayId}`}
          title={openLabel}
        >
          {hasMailAlert && hasNotificationAlert ? (
            <>
              <span className="flex h-full w-1/2 items-center justify-center bg-logoblue text-white">
                M
              </span>
              <span className="h-full w-px bg-white/80" />
              <span className="flex h-full w-1/2 items-center justify-center bg-amber-300 text-amber-950">
                A
              </span>
            </>
          ) : hasMailAlert ? (
            "M"
          ) : hasNotificationAlert ? (
            "A"
          ) : (
            openLabel
          )}
        </button>
      </div>
    </td>
  );
}

export default function BookingArchiveTable({
  orders,
  viewMode,
  onRowClick,
  onAlertClick,
  selectable = false,
  selectedOrderIds = [],
  onToggleOrder,
  onToggleAllVisible,
  visibleColumnIds,
  showPricelistColumn = false,
  locale = "en",
}: BookingArchiveTableProps) {
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const t = (text: string) => bookingText(locale, text);
  const columnOptions = { includePricelist: showPricelistColumn };
  const resolvedVisibleColumnIds =
    visibleColumnIds && visibleColumnIds.length > 0
      ? sanitizeVisibleBookingArchiveColumns(viewMode, visibleColumnIds, columnOptions)
      : getDefaultVisibleBookingArchiveColumns(viewMode, columnOptions);
  const visibleColumnSet = new Set(resolvedVisibleColumnIds);
  const visibleColumns = getBookingArchiveColumns(viewMode, columnOptions).filter(
    (column) => visibleColumnSet.has(column.id),
  );
  const tableWidth = visibleColumns.reduce(
    (totalWidth, column) => totalWidth + COLUMN_WIDTHS[column.id],
    selectable ? SELECT_COLUMN_WIDTH : 0,
  );

  function isColumnVisible(columnId: BookingArchiveColumnId) {
    return visibleColumnSet.has(columnId);
  }

  const allVisibleSelected =
    orders.length > 0 &&
    orders.every((order) => selectedOrderIds.includes(order.id));

  function syncTopScroll(event: React.UIEvent<HTMLDivElement>) {
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollLeft = event.currentTarget.scrollLeft;
    }
  }

  function syncTableScroll(event: React.UIEvent<HTMLDivElement>) {
    if (topScrollRef.current) {
      topScrollRef.current.scrollLeft = event.currentTarget.scrollLeft;
    }
  }

  return (
    <div className="mb-10 min-w-0 w-full">
      <div
        ref={topScrollRef}
        className={`h-4 min-w-0 w-full overflow-x-auto overflow-y-hidden [-webkit-overflow-scrolling:touch] ${ARCHIVE_SCROLLBAR_CLASS}`}
        onScroll={syncTopScroll}
        aria-hidden="true"
      >
        <div
          className="h-px"
          style={{ width: `${tableWidth}px`, minWidth: `${tableWidth}px` }}
        />
      </div>

      <div
        ref={tableScrollRef}
        className={`max-h-[1000] min-w-0 w-full overflow-x-auto overflow-y-auto [-webkit-overflow-scrolling:touch] ${ARCHIVE_SCROLLBAR_CLASS}`}
        onScroll={syncTableScroll}
      >
        <table className="table-fixed border-y border-black/10 text-sm" style={{ width: `${tableWidth}px`, minWidth: `${tableWidth}px` }}>
        <colgroup>
          {selectable ? <col style={{ width: `${SELECT_COLUMN_WIDTH}px` }} /> : null}
          {visibleColumns.map((column) => (
            <col
              key={column.id}
              style={{
                width: `${COLUMN_WIDTHS[column.id]}px`,
                minWidth: `${COLUMN_WIDTHS[column.id]}px`,
                maxWidth: `${COLUMN_WIDTHS[column.id]}px`,
              }}
            />
          ))}
        </colgroup>
        <thead>
          <tr className="border-y border-black/10 bg-black/3 text-left text-textColorSecond">
            {selectable && (
              <th data-selector-cell="true" className="w-12 border-r border-black/3 px-3 py-3 font-medium padding-weird-landscape text-weird-landscape">
                <input type="checkbox" checked={allVisibleSelected} onChange={() => onToggleAllVisible?.()} onClick={(e) => e.stopPropagation()} />
              </th>
            )}

            {viewMode === "ADMIN" && (
              <>
                {isColumnVisible("displayId") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">ID</th>
                ) : null}
                {isColumnVisible("status") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Status")}
                  </th>
                ) : null}
                {isColumnVisible("mail") ? (
                  <th className="w-[60] min-w-[60] border-r border-black/3 px-2 py-3 text-center font-medium text-weird-landscape padding-weird-landscape">
                    {t("Alerts")}
                  </th>
                ) : null}
                {isColumnVisible("deliveryDate") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Delivery date")}
                  </th>
                ) : null}
                {isColumnVisible("timeWindow") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Time window")}
                  </th>
                ) : null}
                {isColumnVisible("createdBy") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">{t("Store")}</th>
                ) : null}
                {isColumnVisible("orderNumber") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Order no.")}
                  </th>
                ) : null}
                {isColumnVisible("customerLabel") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Customer name")}
                  </th>
                ) : null}
                {isColumnVisible("phone") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">{t("Phone")}</th>
                ) : null}
                {isColumnVisible("pickupAddress") ? (
                  <th className="whitespace-nowrap border-r w-[220] min-w-[220] border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Pickup address")}
                  </th>
                ) : null}
                {isColumnVisible("extraPickupAddress") ? (
                  <th className="whitespace-nowrap border-r w-[220] min-w-[220] border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Extra pickup")}
                  </th>
                ) : null}
                {isColumnVisible("deliveryAddress") ? (
                  <th className="whitespace-nowrap border-r w-[220] min-w-[220] border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Delivery address")}
                  </th>
                ) : null}
                {isColumnVisible("orderSummary") ? (
                  <th className="whitespace-nowrap border-r w-[340] min-w-[340] border-black/3 px-4 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Products")}
                  </th>
                ) : null}
                {isColumnVisible("description") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Description")}
                  </th>
                ) : null}
                {isColumnVisible("cashierName") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Cashier name")}
                  </th>
                ) : null}
                {isColumnVisible("cashierPhone") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Cashier phone")}
                  </th>
                ) : null}
                {isColumnVisible("customerComments") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Customer notes")}
                  </th>
                ) : null}
                {isColumnVisible("driverInfo") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Driver info")}
                  </th>
                ) : null}
                {isColumnVisible("subcontractor") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Partner")}
                  </th>
                ) : null}
                {isColumnVisible("driver") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Drivers")}
                  </th>
                ) : null}
                {isColumnVisible("createdAt") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Created at")}
                  </th>
                ) : null}
                {isColumnVisible("updatedAt") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Last edited")}
                  </th>
                ) : null}
                {isColumnVisible("dnbDiscount") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("DNB discount")}
                  </th>
                ) : null}
                {isColumnVisible("pricelist") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Pricelist")}
                  </th>
                ) : null}
                {isColumnVisible("priceExVat") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Price ex. VAT")}
                  </th>
                ) : null}
                {isColumnVisible("priceSubcontractor") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Partner price")}
                  </th>
                ) : null}
              </>
            )}

            {viewMode === "SUBCONTRACTOR" && (
              <>
                {isColumnVisible("displayId") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">ID</th>
                ) : null}
                {isColumnVisible("status") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Status")}
                  </th>
                ) : null}
                {isColumnVisible("deliveryDate") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Delivery date")}
                  </th>
                ) : null}
                {isColumnVisible("timeWindow") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Time window")}
                  </th>
                ) : null}
                {isColumnVisible("customerName") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Customer name")}
                  </th>
                ) : null}
                {isColumnVisible("orderNumber") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Order no.")}
                  </th>
                ) : null}
                {isColumnVisible("pickupAddress") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Pickup address")}
                  </th>
                ) : null}
                {isColumnVisible("extraPickupAddress") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Extra pickup")}
                  </th>
                ) : null}
                {isColumnVisible("deliveryAddress") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Delivery address")}
                  </th>
                ) : null}
                {isColumnVisible("orderSummary") ? (
                  <th className="whitespace-nowrap border-r w-[340] min-w-[340] border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Products")}
                  </th>
                ) : null}
                {isColumnVisible("description") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Description")}
                  </th>
                ) : null}
                {isColumnVisible("cashierName") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Cashier name")}
                  </th>
                ) : null}
                {isColumnVisible("cashierPhone") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Cashier phone")}
                  </th>
                ) : null}
                {isColumnVisible("customerComments") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Customer notes")}
                  </th>
                ) : null}
                {isColumnVisible("driver") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Drivers")}
                  </th>
                ) : null}
                {isColumnVisible("createdBy") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">{t("Store")}</th>
                ) : null}
                {isColumnVisible("createdAt") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Created at")}
                  </th>
                ) : null}
                {isColumnVisible("pricelist") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Pricelist")}
                  </th>
                ) : null}
                {isColumnVisible("priceSubcontractor") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Partner price")}
                  </th>
                ) : null}
              </>
            )}

            {viewMode === "ORDER_CREATOR" && (
              <>
                {isColumnVisible("displayId") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">ID</th>
                ) : null}
                {isColumnVisible("status") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Status")}
                  </th>
                ) : null}
                {isColumnVisible("mail") ? (
                  <th className="w-[60] min-w-[60] border-r border-black/3 px-2 py-3 text-center font-medium padding-weird-landscape text-weird-landscape ">
                    {t("Alerts")}
                  </th>
                ) : null}
                {isColumnVisible("statusNotes") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Status notes")}
                  </th>
                ) : null}
                {isColumnVisible("orderNumber") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Order no.")}
                  </th>
                ) : null}
                {isColumnVisible("description") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Description")}
                  </th>
                ) : null}
                {isColumnVisible("customerName") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Customer name")}
                  </th>
                ) : null}
                {isColumnVisible("phone") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">{t("Phone")}</th>
                ) : null}
                {isColumnVisible("deliveryDate") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Delivery date")}
                  </th>
                ) : null}
                {isColumnVisible("pricelist") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Pricelist")}
                  </th>
                ) : null}
                {isColumnVisible("priceExVat") ? (
                  <th className="whitespace-nowrap border-r border-black/3 px-2 py-3 font-medium padding-weird-landscape text-weird-landscape">
                    {t("Price ex. VAT")}
                  </th>
                ) : null}
              </>
            )}
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr
              key={order.id}
              // Website orders get a light blue tint so they stand out at a
              // glance, not just by their "website" store name.
              className={`cursor-pointer border-b border-black/10 ${
                order.isWebsiteOrder ? "bg-logoblue/6 hover:bg-logoblue/10" : "hover:bg-black/2"
              }`}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('[data-selector-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-alert-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-id-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-order-number-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-phone-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-pickup-address-cell="true"]')) return;
                if ((e.target as HTMLElement).closest('[data-delivery-address-cell="true"]')) return;
                onRowClick(order.id);
              }}
            >
              {selectable && (
                <td data-selector-cell="true" className="border-r border-black/3 px-3 py-2 padding-weird-landscape text-weird-landscape">
                  <input
                    type="checkbox"
                    checked={selectedOrderIds.includes(order.id)}
                    onChange={() => onToggleOrder?.(order.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </td>
              )}

              {viewMode === "ADMIN" && (
                <>
                  {isColumnVisible("displayId") ? (
                    <td data-id-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <span>{formatCell(order.displayId)}</span>
                        <CopyButton value={order.displayId} />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("status") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatStatusCell(order.status, locale, order.paymentStatus)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("mail") ? <AlertCell order={order} onAlertClick={onAlertClick} openLabel={t("Open")} t={t} /> : null}
                  {isColumnVisible("deliveryDate") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDisplayDate(order.deliveryDate)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("timeWindow") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.timeWindow)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("createdBy") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.createdBy)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("orderNumber") ? (
                    <td data-order-number-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.orderNumber)}</Cell>
                        <CopyButton
                          value={order.orderNumber}
                          dataAttribute="data-order-number-cell"
                          ariaLabel="Copy order number"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("customerLabel") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.customerName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("phone") ? (
                    <td data-phone-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.phone)}</Cell>
                        <CopyButton
                          value={order.phone}
                          dataAttribute="data-phone-cell"
                          ariaLabel="Copy phone number"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("pickupAddress") ? (
                    <td data-pickup-address-cell="true" className="max-w-[260] cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.pickupAddress)}</Cell>
                        <CopyButton
                          value={order.pickupAddress}
                          dataAttribute="data-pickup-address-cell"
                          ariaLabel="Copy pickup address"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("extraPickupAddress") ? (
                    <td className="max-w-[220] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{order.extraPickupAddress.length > 0 ? order.extraPickupAddress.join(", ") : "-"}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("deliveryAddress") ? (
                    <td data-delivery-address-cell="true" className="max-w-[220] cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.deliveryAddress)}</Cell>
                        <CopyButton
                          value={order.deliveryAddress}
                          dataAttribute="data-delivery-address-cell"
                          ariaLabel="Copy delivery address"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("orderSummary") ? (
                    <td className="w-[340] min-w-[340] border-r border-black/3 px-3 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell className="whitespace-normal">{renderOrderSummary(order.orderSummaryGroups, order.orderSummaryText)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("description") ? (
                    <td className="max-w-[180] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.description)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("cashierName") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.cashierName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("cashierPhone") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.cashierPhone)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("customerComments") ? (
                    <td className="max-w-[220] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.customerComments)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("driverInfo") ? (
                    <td className="max-w-[180] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.driverInfo)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("subcontractor") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.subcontractor)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("driver") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{getDriverDisplayLabel(order.driver, t("No driver"))}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("createdAt") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDisplayDateTime(order.createdAt)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("updatedAt") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{order.lastEditedBy ? `${formatDisplayDateTime(order.updatedAt)} (${order.lastEditedBy})` : "-"}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("dnbDiscount") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDnbDiscount(getDnbDiscountArchiveAmount(order))}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("pricelist") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.priceListName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("priceExVat") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatMoney(getEffectiveArchiveCustomerTotal(order))}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("priceSubcontractor") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatMoney(getEffectiveArchiveSubcontractorTotal(order))}</Cell>
                    </td>
                  ) : null}
                </>
              )}

              {viewMode === "SUBCONTRACTOR" && (
                <>
                  {isColumnVisible("displayId") ? (
                    <td data-id-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <span>{formatCell(order.displayId)}</span>
                        <CopyButton value={order.displayId} />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("status") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatStatusCell(order.status, locale, order.paymentStatus)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("deliveryDate") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDisplayDate(order.deliveryDate)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("timeWindow") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.timeWindow)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("customerName") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.customerName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("orderNumber") ? (
                    <td data-order-number-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.orderNumber)}</Cell>
                        <CopyButton
                          value={order.orderNumber}
                          dataAttribute="data-order-number-cell"
                          ariaLabel="Copy order number"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("pickupAddress") ? (
                    <td data-pickup-address-cell="true" className="max-w-[260] cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.pickupAddress)}</Cell>
                        <CopyButton
                          value={order.pickupAddress}
                          dataAttribute="data-pickup-address-cell"
                          ariaLabel="Copy pickup address"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("extraPickupAddress") ? (
                    <td className="max-w-[220] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{order.extraPickupAddress.length > 0 ? order.extraPickupAddress.join(", ") : "-"}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("deliveryAddress") ? (
                    <td data-delivery-address-cell="true" className="max-w-[220] cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.deliveryAddress)}</Cell>
                        <CopyButton
                          value={order.deliveryAddress}
                          dataAttribute="data-delivery-address-cell"
                          ariaLabel="Copy delivery address"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("orderSummary") ? (
                    <td className="w-[340] min-w-[340] border-r border-black/3 px-3 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell className="whitespace-normal">{renderOrderSummary(order.orderSummaryGroups, order.orderSummaryText)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("description") ? (
                    <td className="max-w-[180] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.description)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("cashierName") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.cashierName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("cashierPhone") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.cashierPhone)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("customerComments") ? (
                    <td className="max-w-[220] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.customerComments)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("driver") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{getDriverDisplayLabel(order.driver, t("No driver"))}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("createdBy") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.createdBy)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("createdAt") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDisplayDateTime(order.createdAt)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("pricelist") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.priceListName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("priceSubcontractor") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatMoney(getEffectiveArchiveSubcontractorTotal(order))}</Cell>
                    </td>
                  ) : null}
                </>
              )}

              {viewMode === "ORDER_CREATOR" && (
                <>
                  {isColumnVisible("displayId") ? (
                    <td data-id-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <span>{formatCell(order.displayId)}</span>
                        <CopyButton value={order.displayId} />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("status") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatStatusCell(order.status, locale, order.paymentStatus)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("mail") ? <AlertCell order={order} onAlertClick={onAlertClick} openLabel={t("Open")} t={t} /> : null}
                  {isColumnVisible("statusNotes") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.statusNotes)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("orderNumber") ? (
                    <td data-order-number-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.orderNumber)}</Cell>
                        <CopyButton
                          value={order.orderNumber}
                          dataAttribute="data-order-number-cell"
                          ariaLabel="Copy order number"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("description") ? (
                    <td className="max-w-[180] border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.description)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("customerName") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.customerName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("phone") ? (
                    <td data-phone-cell="true" className="cursor-text border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <div className="flex items-center justify-between gap-1">
                        <Cell>{formatCell(order.phone)}</Cell>
                        <CopyButton
                          value={order.phone}
                          dataAttribute="data-phone-cell"
                          ariaLabel="Copy phone number"
                        />
                      </div>
                    </td>
                  ) : null}
                  {isColumnVisible("deliveryDate") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatDisplayDate(order.deliveryDate)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("pricelist") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatCell(order.priceListName)}</Cell>
                    </td>
                  ) : null}
                  {isColumnVisible("priceExVat") ? (
                    <td className="border-r border-black/3 px-2 py-2 font-semibold text-textColorThird padding-weird-landscape text-weird-landscape">
                      <Cell>{formatMoney(getEffectiveArchiveCustomerTotal(order))}</Cell>
                    </td>
                  ) : null}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

        {orders.length === 0 && <div className="py-8 text-center text-textColorThird padding-weird-landscape text-weird-landscape">{t("No orders found")}</div>}
      </div>
    </div>
  );
}
