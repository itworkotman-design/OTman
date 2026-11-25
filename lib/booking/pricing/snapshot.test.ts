import { describe, expect, it } from "vitest";
import { DELIVERY_TYPES } from "@/lib/booking/constants";
import { createDefaultProductDeliveryTypes } from "@/lib/products/deliveryTypes";
import { createDefaultPriceListSettings } from "@/lib/products/priceListSettings";
import type {
  CatalogProduct,
  CatalogSpecialOption,
  SavedProductCard,
} from "@/app/_components/Dahsboard/booking/create/_types/productCard";
import {
  applyOrderPricingSnapshot,
  buildOrderPricingSnapshot,
  type OrderPricingSnapshot,
  pricingSnapshotsEqual,
} from "./snapshot";

function buildProduct(price: string): CatalogProduct {
  return {
    id: "product-1",
    code: "PROD-1",
    label: "Washer",
    active: true,
    productType: "PHYSICAL",
    allowDeliveryTypes: true,
    allowInstallOptions: true,
    allowReturnOptions: false,
    allowExtraServices: false,
    allowDemont: false,
    allowQuantity: true,
    allowPeopleCount: false,
    allowHoursInput: false,
    allowModelNumber: true,
    autoXtraPerPallet: false,
    deliveryTypes: createDefaultProductDeliveryTypes(),
    customSections: [],
    options: [
      {
        id: "install-1",
        code: "INSTALL",
        label: "Install",
        description: "Install",
        category: "install",
        customerPrice: "500",
        subcontractorPrice: "200",
        effectiveCustomerPrice: price,
        active: true,
      },
      {
        id: "install-2",
        code: "INSTALL2",
        label: "Install 2",
        description: "Install 2",
        category: "install",
        customerPrice: "999",
        subcontractorPrice: "999",
        effectiveCustomerPrice: "999",
        active: true,
      },
    ],
  };
}

function buildCard(): SavedProductCard {
  return {
    cardId: 0,
    productId: "product-1",
    modelNumber: "",
    deliveryType: DELIVERY_TYPES.INDOOR,
    amount: 1,
    peopleCount: 1,
    hoursInput: 1,
    selectedInstallOptionIds: ["install-1"],
    selectedExtraOptionIds: [],
    selectedReturnOptionId: null,
    demontEnabled: false,
    selectedTimeOptionIds: [],
    extraTimeHours: 0.5,
    extraPalletEnabled: false,
    extraPalletQty: 1,
    etterEnabled: false,
    etterQty: 1,
    customSectionSelections: [],
  };
}

const specialOptions: CatalogSpecialOption[] = [];

describe("order pricing snapshots", () => {
  it("overlays saved prices onto a changed catalog", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const snapshot = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });

    const applied = applyOrderPricingSnapshot({
      catalogProducts: [buildProduct("450")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
      pricingSnapshot: snapshot,
    });

    expect(applied.catalogProducts[0]?.options[0]?.effectiveCustomerPrice).toBe(
      "300",
    );
  });

  it("detects when current prices differ from the saved snapshot", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const saved = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const current = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("450")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });

    expect(pricingSnapshotsEqual(saved, current)).toBe(false);
  });

  it("compares price strings by cents", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const saved = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("250")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const current = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("250.00")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });

    expect(pricingSnapshotsEqual(saved, current)).toBe(true);
  });

  it("treats numeric snapshot prices as cents", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const saved = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("250")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const current = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("250")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const savedWithNumericCents = {
      ...saved,
      productOptions: {
        ...saved.productOptions,
        "install-1": {
          customerPrice: 50000,
          subcontractorPrice: 20000,
          effectiveCustomerPrice: 25000,
        },
      },
    } as unknown as OrderPricingSnapshot;

    expect(pricingSnapshotsEqual(savedWithNumericCents, current)).toBe(true);
  });

  it("only snapshots selected product options", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const snapshot = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });

    expect(Object.keys(snapshot.productOptions)).toEqual(["install-1"]);
  });

  // A return kept on the product itself (category "return", e.g. the website
  // catalogs) is priced from product.options, so it must be frozen there too.
  it("freezes a selected return option that lives on the product", () => {
    const product = buildProduct("300");
    product.options.push({
      id: "return-1",
      code: "RETURN_RECYCLING",
      label: "Return",
      description: "Return",
      category: "return",
      customerPrice: "260",
      subcontractorPrice: "155",
      effectiveCustomerPrice: "260",
      active: true,
    });
    const snapshot = buildOrderPricingSnapshot({
      productCards: [{ ...buildCard(), selectedReturnOptionId: "return-1" }],
      catalogProducts: [product],
      catalogSpecialOptions: specialOptions,
      priceListSettings: createDefaultPriceListSettings(),
    });

    expect(snapshot.productOptions["return-1"]).toMatchObject({ customerPrice: "260", subcontractorPrice: "155" });
  });

  it("ignores unselected prices from older saved snapshots", () => {
    const card = buildCard();
    const priceListSettings = createDefaultPriceListSettings();
    const saved = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const current = buildOrderPricingSnapshot({
      productCards: [card],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
    });
    const olderSavedSnapshot = {
      ...saved,
      productOptions: {
        ...saved.productOptions,
        "install-2": {
          customerPrice: "100",
          subcontractorPrice: "100",
          effectiveCustomerPrice: "100",
        },
      },
    };

    expect(pricingSnapshotsEqual(olderSavedSnapshot, current)).toBe(true);
  });
});

describe("order pricing snapshots — included km", () => {
  const priceListSettings = createDefaultPriceListSettings();
  const build = (includedKm?: number) =>
    buildOrderPricingSnapshot({
      productCards: [buildCard()],
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
      ...(includedKm === undefined ? {} : { includedKm }),
    });
  const apply = (pricingSnapshot: OrderPricingSnapshot | null, includedKm?: number) =>
    applyOrderPricingSnapshot({
      catalogProducts: [buildProduct("300")],
      catalogSpecialOptions: specialOptions,
      priceListSettings,
      pricingSnapshot,
      ...(includedKm === undefined ? {} : { includedKm }),
    });

  // A snapshot saved before included km existed.
  const withoutIncludedKm = (snapshot: OrderPricingSnapshot): OrderPricingSnapshot => {
    const copy = { ...snapshot };
    delete copy.includedKm;
    return copy;
  };

  it("stores the included km and keeps it when the store's value changes", () => {
    const snapshot = build(28);
    expect(snapshot.includedKm).toBe(28);
    expect(apply(snapshot, 15).includedKm).toBe(28);
  });

  it("uses the current value for an order without a snapshot", () => {
    expect(apply(null, 15).includedKm).toBe(15);
    expect(apply(null).includedKm).toBe(20);
  });

  it("treats a snapshot saved before included km existed as 20 km", () => {
    const olderSnapshot = withoutIncludedKm(build(28));
    expect(apply(olderSnapshot, 28).includedKm).toBe(20);
  });

  it("flags a changed included km as a price change", () => {
    expect(pricingSnapshotsEqual(build(20), build(28))).toBe(false);
    expect(pricingSnapshotsEqual(build(28), build(28))).toBe(true);
  });

  it("an older snapshot without included km equals a current 20 km", () => {
    const olderSnapshot = withoutIncludedKm(build(20));
    expect(pricingSnapshotsEqual(olderSnapshot, build(20))).toBe(true);
    expect(pricingSnapshotsEqual(olderSnapshot, build(28))).toBe(false);
  });
});
