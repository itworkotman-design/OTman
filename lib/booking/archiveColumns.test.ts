import { describe, expect, it } from "vitest";
import type { OrderRow } from "@/app/_components/Dahsboard/booking/archive/types";
import {
  getEffectiveArchiveCustomerTotal,
  getEffectiveArchiveSubcontractorTotal,
  getSelectedArchiveOrdersPriceTotal,
  getBookingArchiveColumns,
  getBookingArchiveExportColumns,
  getBookingArchiveVisibilityStorageKey,
  getDefaultVisibleBookingArchiveColumns,
  getDnbDiscountArchiveAmount,
  getWebsiteOrdersColumns,
  getWebsiteOrdersVisibilityStorageKey,
  getWebsiteOrdersVisibleColumns,
  groupBookingArchiveColumns,
  sanitizeVisibleBookingArchiveColumns,
  sanitizeWebsiteOrdersVisibleColumns,
} from "@/lib/booking/archiveColumns";

function buildOrderRow(overrides?: Partial<OrderRow>): OrderRow {
  return {
    id: "order-1",
    displayId: 1,
    status: "processing",
    statusNotes: "",
    deliveryDate: "2026-05-07",
    timeWindow: "10:00-16:00",
    drivingDistance: "",
    customerName: "Customer",
    customerLabel: "Customer",
    orderNumber: "A-1",
    phone: "",
    email: "",
    floorNo: "",
    lift: "",
    pickupAddress: "",
    extraPickupAddress: [],
    deliveryAddress: "",
    orderSummaryGroups: [],
    orderSummaryText: "",
    productsSummary: "",
    deliveryTypeSummary: "",
    servicesSummary: "",
    description: "",
    cashierName: "",
    cashierPhone: "",
    customerComments: "",
    driverInfo: "",
    subcontractorMembershipId: "",
    driver: "",
    createdAt: "2026-05-07T10:00:00.000Z",
    updatedAt: "2026-05-07T10:00:00.000Z",
    lastInboundEmailAt: null,
    lastOutboundEmailAt: null,
    needsEmailAttention: false,
    unreadInboundEmailCount: 0,
    lastNotificationAt: null,
    needsNotificationAttention: false,
    unreadNotificationCount: 0,
    priceExVat: 1234,
    priceSubcontractor: 567,
    pricingSnapshot: null,
    rabatt: "",
    dnbDiscount: false,
    leggTil: "",
    subcontractorMinus: "",
    subcontractorPlus: "",
    calculatorItems: [],
    customerMembershipId: "",
    createdByEmail: "",
    createdByName: "",
    createdBy: "",
    lastEditedBy: "",
    subcontractor: "",
    priceListId: "",
    priceListName: "",
    ...overrides,
  };
}

describe("sanitizeVisibleBookingArchiveColumns", () => {
  it("migrates legacy summary column ids to the grouped order summary column", () => {
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", [
        "displayId",
        "productsSummary",
        "deliveryTypeSummary",
        "description",
      ]),
    ).toEqual(["displayId", "orderSummary", "description"]);
  });

  it("restores the VAT column when subcontractor price is visible for admins", () => {
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", [
        "displayId",
        "priceSubcontractor",
      ]),
    ).toEqual([
      "displayId",
      "priceExVat",
      "priceSubcontractor",
    ]);
  });

  it("keeps only valid column ids for admin rows without legacy summary columns", () => {
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", [
        "displayId",
        "description",
      ]),
    ).toEqual(["displayId", "description"]);
  });

  it("migrates the legacy admin customer-name column to the creator column", () => {
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", [
        "displayId",
        "customerName",
        "description",
      ]),
    ).toEqual(["displayId", "createdBy", "description"]);
  });

  it("uses subcontractor price instead of full order price for subcontractor rows", () => {
    const columnIds = getBookingArchiveColumns("SUBCONTRACTOR").map(
      (column) => column.id,
    );

    expect(columnIds).toContain("priceSubcontractor");
    expect(columnIds).not.toContain("priceExVat");
  });

  it("includes the normalized driver column in the admin archive", () => {
    const driverColumn = getBookingArchiveColumns("ADMIN").find(
      (column) => column.id === "driver",
    );

    expect(driverColumn?.getExportValue?.(buildOrderRow({ driver: "0" }))).toBe(
      "No driver",
    );
    expect(driverColumn?.getExportValue?.(buildOrderRow({ driver: "RONALDS" }))).toBe(
      "Ronalds",
    );
    expect(
      getBookingArchiveColumns("ORDER_CREATOR").map((column) => column.id),
    ).not.toContain("driver");
  });

  it("includes the normalized driver column in the subcontractor archive, after customer notes", () => {
    const columns = getBookingArchiveColumns("SUBCONTRACTOR");
    const ids = columns.map((column) => column.id);
    const driverColumn = columns.find((column) => column.id === "driver");

    expect(ids.indexOf("driver")).toBe(ids.indexOf("customerComments") + 1);
    expect(driverColumn?.getExportValue?.(buildOrderRow({ driver: "RONALDS" }))).toBe(
      "Ronalds",
    );
    expect(getDefaultVisibleBookingArchiveColumns("SUBCONTRACTOR")).toContain("driver");
  });

  it("uses the driver-column visibility version for admin and subcontractor layouts", () => {
    expect(getBookingArchiveVisibilityStorageKey("ADMIN")).toBe(
      "booking-archive-visible-columns:ADMIN:v2",
    );
    expect(getBookingArchiveVisibilityStorageKey("SUBCONTRACTOR")).toBe(
      "booking-archive-visible-columns:SUBCONTRACTOR:v2",
    );
    expect(getBookingArchiveVisibilityStorageKey("ORDER_CREATOR")).toBe(
      "booking-archive-visible-columns:ORDER_CREATOR",
    );
  });

  it("exports admin prices as numbers without NOK text", () => {
    const row = buildOrderRow();
    const columns = getBookingArchiveColumns("ADMIN");
    const priceExVat = columns.find((column) => column.id === "priceExVat");
    const priceSubcontractor = columns.find(
      (column) => column.id === "priceSubcontractor",
    );

    expect(priceExVat?.getExportValue?.(row)).toBe(1234);
    expect(priceSubcontractor?.getExportValue?.(row)).toBe(567);
  });

  it("exports order-creator prices as numbers without NOK text", () => {
    const row = buildOrderRow({ priceExVat: 987 });
    const priceExVat = getBookingArchiveColumns("ORDER_CREATOR").find(
      (column) => column.id === "priceExVat",
    );

    expect(priceExVat?.getExportValue?.(row)).toBe(987);
  });

  it("calculates effective customer total from discount and add-on adjustments", () => {
    const row = buildOrderRow({
      priceExVat: 1234,
      rabatt: "1234",
      leggTil: "",
    });
    const adminPriceExVat = getBookingArchiveColumns("ADMIN").find(
      (column) => column.id === "priceExVat",
    );

    expect(getEffectiveArchiveCustomerTotal(row)).toBe(0);
    expect(adminPriceExVat?.getExportValue?.(row)).toBe(0);
    expect(getEffectiveArchiveCustomerTotal({
      ...row,
      rabatt: "100",
      leggTil: "25,50",
    })).toBe(1159.5);
  });

  it("uses saved pricing snapshot totals when present", () => {
    const row = buildOrderRow({
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "1519",
      subcontractorMinus: "500",
      pricingSnapshot: {
        version: 1,
        customer: {
          subtotalExVat: 1819,
          discount: 1519,
          extra: 0,
          totalExVat: 300,
          vat: 75,
          totalIncVat: 375,
        },
        subcontractor: {
          subtotal: 900,
          minus: 0,
          plus: 0,
          total: 900,
        },
        lines: [],
      },
    });

    expect(getEffectiveArchiveCustomerTotal(row)).toBe(300);
    expect(getEffectiveArchiveSubcontractorTotal(row)).toBe(900);
  });

  it("exports DNB discount amount for admin rows", () => {
    const row = buildOrderRow({
      dnbDiscount: true,
      rabatt: "920",
      pricingSnapshot: {
        version: 1,
        customer: {
          subtotalExVat: 1000,
          discount: 920,
          extra: 0,
          totalExVat: 80,
          vat: 20,
          totalIncVat: 100,
        },
        subcontractor: {
          subtotal: 0,
          minus: 0,
          plus: 0,
          total: 0,
        },
        lines: [],
      },
    });
    const dnbDiscount = getBookingArchiveColumns("ADMIN").find(
      (column) => column.id === "dnbDiscount",
    );

    expect(getDnbDiscountArchiveAmount(row)).toBe(20);
    expect(dnbDiscount?.getExportValue?.(row)).toBe("20% - NOK 20");
  });

  it("derives zero archive customer total for cancelled rows without a stored discount", () => {
    expect(getEffectiveArchiveCustomerTotal(buildOrderRow({
      status: "cancelled",
      priceExVat: 1234,
      rabatt: "",
      leggTil: "",
    }))).toBe(0);
  });

  it("keeps protected cancelled fee lines visible when no discount is stored", () => {
    expect(getEffectiveArchiveCustomerTotal(buildOrderRow({
      status: "cancelled",
      priceExVat: 1234,
      rabatt: "",
      leggTil: "",
      calculatorItems: [
        {
          cardId: 1,
          productCode: "",
          productName: "Order extras",
          productModelNumber: "",
          deliveryType: "",
          itemType: "EXTRA_OPTION",
          optionCode: "CANCELED",
          optionLabel: "Deviation, dead end; Customer cancelled",
          quantity: 1,
          customerPriceCents: 59000,
          subcontractorPriceCents: 14900,
        },
        {
          cardId: 1,
          productCode: "",
          productName: "Delivery",
          productModelNumber: "",
          deliveryType: "",
          itemType: "EXTRA_OPTION",
          optionCode: "DELIVERY",
          optionLabel: "Delivery",
          quantity: 1,
          customerPriceCents: 64400,
          subcontractorPriceCents: 30000,
        },
      ],
    }))).toBe(590);
  });

  it("does not show negative customer totals for cancelled rows with zeroed stored price and a discount", () => {
    expect(getEffectiveArchiveCustomerTotal(buildOrderRow({
      status: "cancelled",
      priceExVat: 0,
      rabatt: "919",
      leggTil: "",
    }))).toBe(0);
  });

  it("calculates effective subcontractor total from minus and plus adjustments", () => {
    const row = buildOrderRow({
      priceSubcontractor: 567,
      subcontractorMinus: "500",
      subcontractorPlus: "25,50",
    });
    const adminPriceSubcontractor = getBookingArchiveColumns("ADMIN").find(
      (column) => column.id === "priceSubcontractor",
    );

    expect(getEffectiveArchiveSubcontractorTotal(row)).toBe(92.5);
    expect(adminPriceSubcontractor?.getExportValue?.(row)).toBe(92.5);
  });

  it("derives zero archive subcontractor total for cancelled rows without a stored minus", () => {
    expect(getEffectiveArchiveSubcontractorTotal(buildOrderRow({
      status: "cancelled",
      priceSubcontractor: 567,
      subcontractorMinus: "",
      subcontractorPlus: "",
    }))).toBe(0);
  });

  it("keeps protected cancelled subcontractor fee lines visible when no minus is stored", () => {
    expect(getEffectiveArchiveSubcontractorTotal(buildOrderRow({
      status: "cancelled",
      priceSubcontractor: 567,
      subcontractorMinus: "",
      subcontractorPlus: "",
      calculatorItems: [
        {
          cardId: 1,
          productCode: "",
          productName: "Order extras",
          productModelNumber: "",
          deliveryType: "",
          itemType: "EXTRA_OPTION",
          optionCode: "CANCELED",
          optionLabel: "Deviation, dead end; Customer cancelled",
          quantity: 1,
          customerPriceCents: 59000,
          subcontractorPriceCents: 14900,
        },
        {
          cardId: 1,
          productCode: "",
          productName: "Delivery",
          productModelNumber: "",
          deliveryType: "",
          itemType: "EXTRA_OPTION",
          optionCode: "DELIVERY",
          optionLabel: "Delivery",
          quantity: 1,
          customerPriceCents: 64400,
          subcontractorPriceCents: 30000,
        },
      ],
    }))).toBe(149);
  });

  it("does not show negative subcontractor totals for cancelled rows with zeroed stored price and a minus", () => {
    expect(getEffectiveArchiveSubcontractorTotal(buildOrderRow({
      status: "cancelled",
      priceSubcontractor: 0,
      subcontractorMinus: "600",
      subcontractorPlus: "",
    }))).toBe(0);
  });

  it("sums the selected-order price total using the subcontractor price for subcontractor rows, not the customer price", () => {
    const orders = [
      buildOrderRow({ id: "order-1", priceExVat: 1000, priceSubcontractor: 400 }),
      buildOrderRow({ id: "order-2", priceExVat: 2000, priceSubcontractor: 800 }),
    ];

    expect(
      getSelectedArchiveOrdersPriceTotal(orders, ["order-1", "order-2"], "SUBCONTRACTOR"),
    ).toBe(1200);
    expect(
      getSelectedArchiveOrdersPriceTotal(orders, ["order-1", "order-2"], "ADMIN"),
    ).toBe(3000);
  });

  it("only sums the price of orders that are actually selected", () => {
    const orders = [
      buildOrderRow({ id: "order-1", priceExVat: 1000, priceSubcontractor: 400 }),
      buildOrderRow({ id: "order-2", priceExVat: 2000, priceSubcontractor: 800 }),
    ];

    expect(
      getSelectedArchiveOrdersPriceTotal(orders, ["order-2"], "SUBCONTRACTOR"),
    ).toBe(800);
  });
});

describe("pricelist column (includePricelist option)", () => {
  it("excludes the pricelist column by default for every view mode", () => {
    expect(
      getBookingArchiveColumns("ADMIN").map((column) => column.id),
    ).not.toContain("pricelist");
    expect(
      getBookingArchiveColumns("SUBCONTRACTOR").map((column) => column.id),
    ).not.toContain("pricelist");
    expect(
      getBookingArchiveColumns("ORDER_CREATOR").map((column) => column.id),
    ).not.toContain("pricelist");
  });

  it("includes the pricelist column immediately before priceExVat for ADMIN when opted in", () => {
    const ids = getBookingArchiveColumns("ADMIN", { includePricelist: true }).map(
      (column) => column.id,
    );
    expect(ids.indexOf("pricelist")).toBe(ids.indexOf("priceExVat") - 1);
  });

  it("includes the pricelist column immediately before priceExVat for ORDER_CREATOR when opted in", () => {
    const ids = getBookingArchiveColumns("ORDER_CREATOR", {
      includePricelist: true,
    }).map((column) => column.id);
    expect(ids.indexOf("pricelist")).toBe(ids.indexOf("priceExVat") - 1);
  });

  it("includes the pricelist column immediately before priceSubcontractor for SUBCONTRACTOR when opted in", () => {
    const ids = getBookingArchiveColumns("SUBCONTRACTOR", {
      includePricelist: true,
    }).map((column) => column.id);
    expect(ids.indexOf("pricelist")).toBe(ids.indexOf("priceSubcontractor") - 1);
  });

  it("excludes the pricelist id from the default and sanitized visible columns by default", () => {
    expect(getDefaultVisibleBookingArchiveColumns("ADMIN")).not.toContain(
      "pricelist",
    );
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", ["displayId", "pricelist"]),
    ).not.toContain("pricelist");
  });

  it("includes the pricelist id in the default and sanitized visible columns when opted in", () => {
    expect(
      getDefaultVisibleBookingArchiveColumns("ADMIN", { includePricelist: true }),
    ).toContain("pricelist");
    expect(
      sanitizeVisibleBookingArchiveColumns("ADMIN", ["displayId", "pricelist"], {
        includePricelist: true,
      }),
    ).toContain("pricelist");
  });

  it("renders the pricelist name for export, falling back to a dash when empty", () => {
    const withName = getBookingArchiveColumns("ADMIN", {
      includePricelist: true,
    }).find((column) => column.id === "pricelist");

    expect(withName?.getExportValue?.(buildOrderRow({ priceListName: "Standard" }))).toBe(
      "Standard",
    );
    expect(withName?.getExportValue?.(buildOrderRow({ priceListName: "" }))).toBe("-");
  });

  it("excludes the pricelist column from export columns unless opted in", () => {
    const exportColumns = getBookingArchiveExportColumns("ADMIN", [
      "displayId",
      "pricelist",
    ]);
    expect(exportColumns.map((column) => column.id)).not.toContain("pricelist");

    const exportColumnsIncluded = getBookingArchiveExportColumns(
      "ADMIN",
      ["displayId", "pricelist"],
      { includePricelist: true },
    );
    expect(exportColumnsIncluded.map((column) => column.id)).toContain("pricelist");
  });
});

describe("homepage (WHITE_GOODS) orders in the Price ex. VAT column", () => {
  // Website orders store their prices ex. VAT like every other order, so the
  // column shows the stored total as it is.
  it("shows the stored total ex. VAT", () => {
    expect(getEffectiveArchiveCustomerTotal(buildOrderRow({ websiteOrderKind: "WHITE_GOODS", priceExVat: 35156 }))).toBe(35156);
  });

  it("uses the pricing snapshot's total the same way", () => {
    expect(
      getEffectiveArchiveCustomerTotal(
        buildOrderRow({ websiteOrderKind: "WHITE_GOODS", priceExVat: 1, pricingSnapshot: { customer: { totalExVat: 1000 } } }),
      ),
    ).toBe(1000);
  });

  it("leaves every other order (real ex-VAT totals) and the partner price alone", () => {
    expect(getEffectiveArchiveCustomerTotal(buildOrderRow({ priceExVat: 43945 }))).toBe(43945);
    expect(getEffectiveArchiveSubcontractorTotal(buildOrderRow({ websiteOrderKind: "WHITE_GOODS", priceSubcontractor: 567 }))).toBe(567);
  });

  it("sums the selection ex. VAT too", () => {
    const rows = [buildOrderRow({ id: "a", websiteOrderKind: "WHITE_GOODS", priceExVat: 1000 }), buildOrderRow({ id: "b", priceExVat: 100 })];
    expect(getSelectedArchiveOrdersPriceTotal(rows, ["a", "b"], "ADMIN")).toBe(1100);
  });
});

describe("getWebsiteOrdersVisibleColumns", () => {
  it("shows the public order number the customer was given", () => {
    expect(getWebsiteOrdersVisibleColumns()).toContain("orderNumber");
  });

  it("hides the store/cashier/DNB columns that never apply to website orders", () => {
    const columns = getWebsiteOrdersVisibleColumns();
    for (const hidden of ["createdBy", "cashierName", "cashierPhone", "dnbDiscount"] as const) {
      expect(columns).not.toContain(hidden);
    }
  });
});

describe("getWebsiteOrdersColumns", () => {
  it("offers only the website-relevant columns in the column picker", () => {
    const ids = getWebsiteOrdersColumns().map((column) => column.id);
    expect(ids).toEqual(getWebsiteOrdersVisibleColumns());
    expect(ids).toContain("orderNumber");
    expect(ids).not.toContain("cashierName");
  });
});

describe("sanitizeWebsiteOrdersVisibleColumns", () => {
  it("drops store/cashier/DNB and unknown ids from a saved layout", () => {
    expect(sanitizeWebsiteOrdersVisibleColumns(["cashierName", "phone", "bogus", "orderNumber"])).toEqual(["orderNumber", "phone"]);
  });

  it("falls back to the website defaults when nothing usable is left", () => {
    expect(sanitizeWebsiteOrdersVisibleColumns([])).toEqual(getWebsiteOrdersVisibleColumns());
    expect(sanitizeWebsiteOrdersVisibleColumns(["cashierName", "dnbDiscount"])).toEqual(getWebsiteOrdersVisibleColumns());
  });
});

describe("groupBookingArchiveColumns", () => {
  it("groups the admin columns into categories in a fixed order, keeping column order within a group", () => {
    const groups = groupBookingArchiveColumns(
      getBookingArchiveColumns("ADMIN", { includePricelist: true }),
    );

    expect(groups.map((group) => group.category)).toEqual([
      "Order",
      "Date & time",
      "Customer",
      "Addresses",
      "Store",
      "Partner & driver",
      "Price",
      "History",
    ]);
    expect(groups.find((g) => g.category === "Partner & driver")?.columns.map((c) => c.id)).toEqual([
      "driverInfo",
      "subcontractor",
      "driver",
    ]);
    expect(groups.find((g) => g.category === "Price")?.columns.map((c) => c.id)).toEqual([
      "dnbDiscount",
      "pricelist",
      "priceExVat",
      "priceSubcontractor",
    ]);
  });

  it("keeps every column exactly once", () => {
    for (const viewMode of ["ADMIN", "SUBCONTRACTOR", "ORDER_CREATOR"] as const) {
      const columns = getBookingArchiveColumns(viewMode, { includePricelist: true });
      const grouped = groupBookingArchiveColumns(columns).flatMap((g) => g.columns.map((c) => c.id));
      expect([...grouped].sort()).toEqual(columns.map((c) => c.id).sort());
    }
  });

  it("omits categories that have no columns", () => {
    const groups = groupBookingArchiveColumns(getBookingArchiveColumns("ORDER_CREATOR"));
    expect(groups.map((group) => group.category)).not.toContain("Addresses");
    expect(groups.every((group) => group.columns.length > 0)).toBe(true);
  });
});

describe("getWebsiteOrdersVisibilityStorageKey", () => {
  it("keeps the website page's column layout separate from the main admin archive", () => {
    expect(getWebsiteOrdersVisibilityStorageKey()).not.toBe(getBookingArchiveVisibilityStorageKey("ADMIN"));
  });
});
