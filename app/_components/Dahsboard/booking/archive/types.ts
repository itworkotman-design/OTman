import type { OrderSummaryGroup } from "@/lib/orders/orderSummary";

export type BookingArchiveViewMode =
  | "ADMIN"
  | "SUBCONTRACTOR"
  | "ORDER_CREATOR";

export type BookingArchiveFilters = {
  status: string;
  search: string;
  fromDate: string;
  toDate: string;

  subcontractorId: string;
  createdById: string;
  drivers: string[];
  pricelistId: string;
  customPickupAddressId: string;

  page: number;
  rowsPerPage: number;
};

export type BookingArchiveAccess = {
  viewMode: BookingArchiveViewMode;
  canEdit: boolean;
  canFilterSubcontractor: boolean;
  canFilterCreatedBy: boolean;
  lockedSubcontractorId: string | null;
  lockedCreatedById: string | null;
};

export type BookingArchiveOption = {
  id: string;
  label: string;
  email?: string;
  warehouseEmail?: string;
};

export type OrderRow = {
  id: string;
  displayId: number;
  status: string;
  statusNotes: string;
  deliveryDate: string;
  timeWindow: string;
  drivingDistance: string;
  customerName: string;
  customerLabel: string;
  orderNumber: string;
  phone: string;
  email: string;
  floorNo: string;
  lift: string;
  pickupAddress: string;
  extraPickupAddress: string[];
  deliveryAddress: string;
  orderSummaryGroups: OrderSummaryGroup[];
  orderSummaryText: string;
  productsSummary: string;
  deliveryTypeSummary: string;
  servicesSummary: string;
  description: string;
  cashierName: string;
  cashierPhone: string;
  customerComments: string;
  driverInfo: string;
  subcontractorMembershipId: string;
  driver: string;
  createdAt: string;
  updatedAt: string;
  lastInboundEmailAt: string | null;
  lastOutboundEmailAt: string | null;
  needsEmailAttention: boolean;
  unreadInboundEmailCount: number;
  lastNotificationAt: string | null;
  needsNotificationAttention: boolean;
  unreadNotificationCount: number;
  // Alerts-column markers; only ever true for admins (see /api/orders).
  gsmSentAt?: string | null;
  prepareEmailSentAt?: string | null;
  smsStatus?: "SENT" | "DELIVERED" | "FAILED" | null;
  smsAt?: string | null;
  smsCount?: number;
  priceExVat: number;
  priceSubcontractor: number;
  pricingSnapshot: unknown;
  rabatt: string;
  dnbDiscount: boolean;
  leggTil: string;
  subcontractorMinus: string;
  subcontractorPlus: string;
  calculatorItems: OrderCalculatorItem[];
  customerMembershipId: string;
  createdByEmail: string;
  createdByName: string;
  createdBy: string;
  lastEditedBy: string;
  subcontractor: string;
  priceListId: string;
  priceListName: string;
  // "WHITE_GOODS" = a homepage catalog order (priced ex. VAT like the rest;
  // see lib/booking/pricing/websiteVat.ts).
  websiteOrderKind?: string | null;
  // Homepage orders paid by faktura: "pending" | "paid" (lib/orders/manualPayments.ts).
  paymentStatus?: string | null;
  // Placed through the public website (shown with a blue tint).
  isWebsiteOrder?: boolean;
};

export type OrderCalculatorItem = {
  cardId: number;
  productCode: string;
  productName: string;
  productModelNumber: string;
  deliveryType: string;
  itemType:
    | "PRODUCT_CARD"
    | "BASE_OPTION"
    | "INSTALL_OPTION"
    | "EXTRA_OPTION"
    | "RETURN_OPTION";
  optionCode: string;
  optionLabel: string;
  quantity: number;
  customerPriceCents: number | null;
  subcontractorPriceCents: number | null;
};
