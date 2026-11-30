import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  membershipFindUnique: vi.fn(),
  orderCreate: vi.fn(),
  orderItemCreateMany: vi.fn(),
  getWebsiteOrderCatalog: vi.fn(),
  getRouteDistance: vi.fn(async () => ({ distanceKm: "171.12", stopAddresses: [] })),
}));

// The plumber alert reads order lines this mock prisma doesn't have; it has its own tests.
vi.mock("@/lib/orders/alerts/plumberAlert", () => ({ createPlumberAlert: vi.fn(), buildPlumberAlert: vi.fn(), findPlumberWork: vi.fn() }));
vi.mock("@/lib/customerAccounts/welcomeWebsiteOrderCustomer", () => ({ welcomeWebsiteOrderCustomer: vi.fn() }));
// A store pickup needs its pickup document staged under the token.
const STAGED_PICKUP_DOCUMENT = vi.hoisted(() => ({ id: "d1", filename: "Pickup 1 - kvittering.pdf", mimeType: "application/pdf", sizeBytes: 1, storagePath: "s3://orders/kvittering.pdf" }));
vi.mock("@/lib/db", () => ({
  prisma: {
    membership: { findUnique: mocks.membershipFindUnique },
    order: { create: mocks.orderCreate },
    orderItem: { createMany: mocks.orderItemCreateMany },
    pendingQuoteAttachment: { findMany: async () => [STAGED_PICKUP_DOCUMENT], update: async () => ({}), deleteMany: async () => ({ count: 1 }) },
    orderAttachment: { create: async () => ({}) },
  },
}));
vi.mock("@/lib/content/websiteOrderCatalog", () => ({ getWebsiteOrderCatalog: mocks.getWebsiteOrderCatalog }));
vi.mock("@/lib/orders/orderNumber", () => ({ reserveNextManualOrderNumber: vi.fn().mockResolvedValue(20012) }));
vi.mock("@/lib/orders/orderEvents", () => ({ createOrderCreatedEvent: vi.fn(), buildOrderEventSnapshot: vi.fn() }));
vi.mock("@/lib/orders/orderNotifications", () => ({ createOrderNotification: vi.fn() }));
// The km charge comes from the server's own Mapbox lookup, never from the request.
vi.mock("@/lib/integrations/mapbox/routeDistance", () => ({ getRouteDistance: mocks.getRouteDistance }));

import { createEmptyProductCard, type CatalogProduct } from "@/app/_components/Dahsboard/booking/create/_types/productCard";
import { DELIVERY_TYPES } from "@/lib/booking/constants";
import { normalizePriceListSettings } from "@/lib/products/priceListSettings";
import { priceWebsiteOrder } from "@/lib/booking/pricing/priceWebsiteOrder";

const deliveryType = (key: string, price: string, label: string) => ({
  key: key as CatalogProduct["deliveryTypes"][number]["key"],
  enabled: true,
  code: key,
  label,
  price,
  subcontractorPrice: "100",
  xtraPrice: "235",
  xtraSubcontractorPrice: "50",
  allowInstallOptions: true,
  allowExtraServices: true,
  allowReturnOptions: true,
  allowModelNumber: false,
});

const washer: CatalogProduct = {
  id: "p-wm",
  code: "WG_WASHING_MACHINE",
  label: "Washing machine",
  active: true,
  productType: "PHYSICAL",
  allowDeliveryTypes: true,
  allowInstallOptions: true,
  allowReturnOptions: true,
  allowExtraServices: true,
  allowDemont: false,
  allowQuantity: true,
  allowPeopleCount: false,
  allowHoursInput: false,
  allowModelNumber: false,
  autoXtraPerPallet: false,
  deliveryTypes: [deliveryType(DELIVERY_TYPES.INDOOR, "690", "Delivery with carry-in")],
  customSections: [],
  options: [
    {
      id: "ret-1",
      code: "RETURN_RECYCLING",
      label: "Retur av gammel vare til gjenvinning",
      description: "",
      category: "return",
      customerPrice: "260",
      subcontractorPrice: "120",
      effectiveCustomerPrice: "260",
      active: true,
    },
  ],
};
const priceListSettings = normalizePriceListSettings(null);

const cards = [
  { ...createEmptyProductCard(0), productId: "p-wm", amount: 1, deliveryType: DELIVERY_TYPES.INDOOR, selectedReturnOptionId: "ret-1" },
];

// The server's price: ex. VAT (stored) and incl. VAT summed per line (what the
// customer is shown and confirms as shownTotal).
function serverPrice(drivingDistance: string) {
  return priceWebsiteOrder({
    cards,
    catalogProducts: [washer],
    catalogSpecialOptions: [],
    priceListSettings,
    drivingDistance,
    expressDelivery: false,
    extraPickups: [],
    pickupFloor: 0,
    deliveryFloor: 0,
    pickupLiftAvailable: true,
    deliveryLiftAvailable: false,
    extraPickupFloors: [],
  }).customerTotals;
}

function serverTotal(drivingDistance: string) {
  return serverPrice(drivingDistance).totalIncVat;
}

function body(overrides: Record<string, unknown> = {}) {
  return {
    productCards: cards,
    pickupSource: "store",
    pickupDocumentToken: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    pickupPlaceName: "Power",
    pickupAddress: "Smalvollveien 65, Oslo",
    deliveryAddress: "Otto Blehrs vei 25c, Nesøya",
    drivingDistance: "171.12",
    name: "Ralfs",
    phone: "93004023",
    email: "customer@example.com",
    preferredDate: "2030-01-08",
    timeWindow: "10:00-16:00",
    ...overrides,
  };
}

async function post(payload: unknown) {
  vi.resetModules();
  const { POST } = await import("./route");
  return POST(new Request("http://localhost/api/site/white-goods-order", { method: "POST", body: JSON.stringify(payload) }));
}

describe("POST /api/site/white-goods-order — the price the customer saw", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WEBSITE_MEMBERSHIP_ID = "m-web";
    mocks.membershipFindUnique.mockResolvedValue({ id: "m-web", companyId: "c1", status: "ACTIVE" });
    mocks.getWebsiteOrderCatalog.mockResolvedValue({
      priceListId: "pl-1",
      products: [washer],
      specialOptions: [],
      priceListSettings,
    });
    mocks.orderCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "o1", ...data }));
    mocks.orderItemCreateMany.mockResolvedValue({ count: 0 });
  });

  it("stores the order ex. VAT, charging exactly the total incl. VAT the customer was shown, with lines that add up", async () => {
    const { totalExVat, totalIncVat } = serverPrice("171.12");
    expect(totalIncVat).toBeGreaterThan(totalExVat);
    const res = await post(body({ shownTotal: totalIncVat }));
    expect(res.status).toBe(200);

    const data = mocks.orderCreate.mock.calls[0]![0].data;
    expect(data.priceExVat).toBe(Math.round(totalExVat));
    expect(data.pricingSnapshot.customer).toMatchObject({ totalExVat, totalIncVat });
    expect(data.websiteBookingDetails.shownTotal).toBe(totalIncVat);
    const total = totalExVat;

    const items = mocks.orderItemCreateMany.mock.calls[0]![0].data as { customerPriceCents: number | null; itemType: string }[];
    expect(items).toEqual(
      expect.arrayContaining([expect.objectContaining({ itemType: "RETURN_OPTION", customerPriceCents: 26000 })]),
    );
    const linesTotal = items.reduce((sum, item) => sum + (item.customerPriceCents ?? 0), 0) / 100;
    const extrasTotal = (data.websiteBookingDetails.orderExtras as { price: number }[]).reduce((s, e) => s + e.price, 0);
    expect(linesTotal + extrasTotal).toBeCloseTo(total, 2);
  });

  it("prices the km from its own driving-distance lookup, never from a distance the request sends", async () => {
    const res = await post(body({ drivingDistance: "0", shownTotal: serverTotal("171.12") }));

    expect(res.status).toBe(200);
    expect(mocks.getRouteDistance).toHaveBeenCalledWith({
      pickupAddress: "Smalvollveien 65, Oslo",
      extraPickupAddresses: [],
      deliveryAddress: "Otto Blehrs vei 25c, Nesøya",
    });
    expect(mocks.orderCreate.mock.calls[0]![0].data.drivingDistance).toBe("171.12");

    // A cheaper total worked out from a made-up distance is refused.
    const cheated = await post(body({ drivingDistance: "0", shownTotal: serverTotal("0") }));
    expect(cheated.status).toBe(409);
  });

  it("refuses the order when the shown total isn't what the server calculates, and says the real price", async () => {
    const total = serverTotal("171.12");
    const res = await post(body({ shownTotal: total + 1160 }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, reason: "PRICE_CHANGED", total });
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  it("stores which product cards each pickup stop collects", async () => {
    const total = serverTotal("171.12");
    const res = await post(body({ shownTotal: total, pickupCardIds: [0, "x"] }));
    expect(res.status).toBe(200);
    expect(mocks.orderCreate.mock.calls[0]![0].data.websiteBookingDetails.pickups[0].cardIds).toEqual([0]);
  });

  it("writes one description line per pickup stop", async () => {
    const total = serverTotal("171.12");
    const res = await post(
      body({
        shownTotal: total,
        pickupPlaceName: "power",
        pickupProductNames: ["Vaskemaskin"],
        extraPickupLocations: [
          {
            source: "private",
            address: "Eivind Olsens vei, 3016 Drammen, Norge",
            floor: 10,
            liftAvailable: false,
            contactName: "troll",
            contactPhone: "00000000",
            productNames: ["Kommode"],
          },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.orderCreate.mock.calls[0]![0].data.description).toBe(
      [
        "Pickup 1 - Store: Power (Smalvollveien 65, Oslo) - picking up: Vaskemaskin",
        "",
        "Pickup 2 - Private: Troll / 00000000 (Eivind Olsens vei, 3016 Drammen, Norge) - picking up: Kommode",
        "    *floor 10, no lift",
      ].join("\n"),
    );
  });

  it("keeps each pickup stop's comment in the description and the booking details", async () => {
    const total = serverTotal("171.12");
    const res = await post(
      body({
        shownTotal: total,
        pickupPlaceName: "power",
        pickupComment: "Hentes i varemottaket",
        pickupProductNames: ["Vaskemaskin"],
        extraPickupLocations: [
          {
            source: "private",
            address: "Eivind Olsens vei, 3016 Drammen, Norge",
            floor: 10,
            liftAvailable: false,
            contactName: "troll",
            contactPhone: "00000000",
            productNames: ["Kommode"],
            comment: "Kodelås 1234",
          },
        ],
      }),
    );
    expect(res.status).toBe(200);
    const data = mocks.orderCreate.mock.calls[0]![0].data;
    expect(data.description).toBe(
      [
        "Pickup 1 - Store: Power (Smalvollveien 65, Oslo) - picking up: Vaskemaskin",
        "    *comment: Hentes i varemottaket",
        "",
        "Pickup 2 - Private: Troll / 00000000 (Eivind Olsens vei, 3016 Drammen, Norge) - picking up: Kommode",
        "    *floor 10, no lift",
        "    *comment: Kodelås 1234",
      ].join("\n"),
    );
    expect(data.websiteBookingDetails.pickups.map((p: { comment?: string }) => p.comment)).toEqual([
      "Hentes i varemottaket",
      "Kodelås 1234",
    ]);
  });

  it("keeps the delivery's comment in the description and the booking details", async () => {
    const res = await post(body({ shownTotal: serverTotal("171.12"), deliveryComment: " Ring på, kodelås 4321 " }));
    expect(res.status).toBe(200);
    const data = mocks.orderCreate.mock.calls[0]![0].data;
    expect(data.description).toContain(["Delivery", "    *comment: Ring på, kodelås 4321"].join("\n"));
    expect(data.websiteBookingDetails.delivery.comment).toBe("Ring på, kodelås 4321");
  });

  it("refuses an order that doesn't say what total the customer saw", async () => {
    const res = await post(body());
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("SHOWN_TOTAL_REQUIRED");
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  // The booking app's pricing snapshot: an admin save keeps these prices
  // until someone picks "Use new price".
  it("freezes the catalog prices it charged on every saved card", async () => {
    await post(body({ shownTotal: serverTotal("171.12") }));
    const saved = mocks.orderCreate.mock.calls[0]![0].data.productCardsSnapshot;
    expect(saved[0].pricingSnapshot).toMatchObject({
      deliveryTypes: { [`p-wm:${DELIVERY_TYPES.INDOOR}`]: { price: "690" } },
      specialOptions: {},
    });
  });

  it("never prices with catalog prices sent from the browser", async () => {
    const cheap = {
      productOptions: {},
      specialOptions: {},
      deliveryTypes: { [`p-wm:${DELIVERY_TYPES.INDOOR}`]: { price: "1", subcontractorPrice: "1", xtraPrice: "1", xtraSubcontractorPrice: "1" } },
      autoDeliveryPrices: {},
      customSectionOptions: {},
      priceListSettings,
    };
    const res = await post(body({ productCards: [{ ...cards[0], pricingSnapshot: cheap }], shownTotal: serverTotal("171.12") }));
    expect(res.status).toBe(200);
    expect(mocks.orderCreate.mock.calls[0]![0].data.productCardsSnapshot[0].pricingSnapshot.deliveryTypes).toMatchObject({
      [`p-wm:${DELIVERY_TYPES.INDOOR}`]: { price: "690" },
    });
  });

  it("refuses an order the catalog has no price for (a delivery type missing), instead of storing it without that charge", async () => {
    const noCarryIn = { ...washer, deliveryTypes: [] };
    mocks.getWebsiteOrderCatalog.mockResolvedValue({ priceListId: "pl-1", products: [noCarryIn], specialOptions: [], priceListSettings });
    const shownTotal = priceWebsiteOrder({
      cards,
      catalogProducts: [noCarryIn],
      catalogSpecialOptions: [],
      priceListSettings,
      drivingDistance: "171.12",
      expressDelivery: false,
      extraPickups: [],
      pickupFloor: 0,
      deliveryFloor: 0,
      pickupLiftAvailable: true,
      deliveryLiftAvailable: false,
      extraPickupFloors: [],
    }).customerTotals.totalIncVat;

    const res = await post(body({ shownTotal }));

    expect(res.status).toBe(409);
    expect((await res.json()).reason).toBe("PRICING_INCOMPLETE");
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });
});
