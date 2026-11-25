import type { CatalogProduct, CatalogSpecialOption, SavedProductCard } from "@/app/_components/Dahsboard/booking/create/_types/productCard";
import { DELIVERY_TYPES, OPTION_CODES } from "@/lib/booking/constants";
import { normalizeHoursInput } from "@/lib/booking/hoursInput";
import { getProductDeliveryTypeCode, getProductDeliveryTypeLabel, getProductDeliveryTypePrice } from "@/lib/products/deliveryTypes";
import { normalizeProductAutoDeliveryPrice } from "@/lib/products/autoDeliveryPrice";
import { isCustomSectionVisibleForDeliveryType } from "@/lib/products/customSections";
import { isModelNumberEnabled } from "@/lib/products/modelNumber";
import type { ProductBreakdown, ProductCardLineItem } from "@/lib/booking/pricing/types";
import {
  canApplyReturnOption,
  findAutomaticXtraSpecialOption,
  getAutomaticXtraDeliveryCardIds,
  isReturnOnlyDeliveryType,
  isTransportDeliveryType,
  usesTransportDeliveryPricing,
} from "@/lib/booking/pricing/sharedDeliveryLogic";
import {
  isInstallOption,
  isReturnOption,
  isXtraOption,
  isExtraCheckboxOption,
  normalizedUpper,
  isDeliveryTypeWithExtraAmount,
  showsInstallOptions,
  showsExtraCheckboxes,
} from "@/lib/booking/pricing/rules";
import { resolveSizeBracketCharge, splitSizeBracketOptionIds } from "@/lib/booking/pricing/sizeBrackets";
import { otherManufacturerLabel } from "@/lib/booking/otherManufacturer";
import { tvSetupLabel } from "@/lib/booking/tvSetup";

const PALLET_EXTRA_CODE = "PALLXTRAS1";
const PALLET_EXTRA_LABEL = "Ekstra pall";

type BuildProductBreakdownsOptions = {
  zeroBaseDeliveryPricesOver100Km?: boolean;
  forcedXtraDeliveryCardIds?: Set<number>;
  xtraPalletPrice?: number;
  xtraPalletSubcontractorPrice?: number;
  installOnlyVisitPricing?: boolean;
};

type ReturnPricingState = {
  hasTransportCovered: boolean;
  hasReturnInApplied: boolean;
  returnInCardId: number | null;
};

function shouldUseXtraDeliveryPricing(xtraDeliveryCardIds: Set<number>, currentCardId: number) {
  return xtraDeliveryCardIds.has(currentCardId);
}

function parsePrice(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

// Over 100 km the per-km charge replaces the base delivery price. Exported so
// buildOrderItemsFromCards stores the same (zeroed) delivery line.
export function shouldZeroBaseDeliveryPrice(
  deliveryType: SavedProductCard["deliveryType"],
  _useXtraDeliveryPricing: boolean,
  zeroBaseDeliveryPricesOver100Km: boolean,
) {
  if (!zeroBaseDeliveryPricesOver100Km) {
    return false;
  }

  return (
    deliveryType === DELIVERY_TYPES.INDOOR ||
    deliveryType === DELIVERY_TYPES.FIRST_STEP ||
    deliveryType === DELIVERY_TYPES.INSTALL_ONLY ||
    deliveryType === DELIVERY_TYPES.RETURN_ONLY
  );
}

function getOrderHasTransportCovered(
  cards: SavedProductCard[],
  catalogProducts: CatalogProduct[],
) {
  return cards.some((card) => {
    if (!card.productId || !isTransportDeliveryType(card.deliveryType)) {
      return false;
    }

    const product =
      catalogProducts.find((item) => item.id === card.productId && item.active) ??
      null;

    return !!product && usesTransportDeliveryPricing(card, product);
  });
}

function getReturnInCardId(
  cards: SavedProductCard[],
  catalogProducts: CatalogProduct[],
) {
  const candidates = cards
    .map((card) => {
      if (!card.productId || !isReturnOnlyDeliveryType(card.deliveryType)) {
        return null;
      }

      const product =
        catalogProducts.find((item) => item.id === card.productId && item.active) ??
        null;

      if (!product?.allowDeliveryTypes) {
        return null;
      }

      return {
        cardId: card.cardId,
        productLabel: product.label.trim().toLowerCase(),
        productCode: product.code.trim().toLowerCase(),
        productId: product.id.trim().toLowerCase(),
      };
    })
    .filter((item) => item !== null);

  if (candidates.length === 0) {
    return null;
  }

  const [primary] = [...candidates].sort((a, b) => {
    const labelCompare = a.productLabel.localeCompare(b.productLabel);
    if (labelCompare !== 0) return labelCompare;

    const codeCompare = a.productCode.localeCompare(b.productCode);
    if (codeCompare !== 0) return codeCompare;

    const idCompare = a.productId.localeCompare(b.productId);
    if (idCompare !== 0) return idCompare;

    return a.cardId - b.cardId;
  });

  return primary.cardId;
}

// Two different catalogs model "return" selection differently: the
// dashboard's booking-create flow offers one global choice of return method
// (RETURNSTORE/RETURNREC in catalogSpecialOptions, same price for every
// product), while the website's white-goods catalog prices "return old
// product for recycling" per product (e.g. Side-by-side fridge costs more to
// return) as a plain ProductOption on the product itself. selectedReturnOptionId
// can be either kind of id, so this checks catalogSpecialOptions first and
// falls back to the product's own return-category option.
function findSelectedReturnOption(
  product: CatalogProduct,
  catalogSpecialOptions: CatalogSpecialOption[],
  selectedReturnOptionId: string | null,
) {
  if (!selectedReturnOptionId) return null;

  const specialOption = catalogSpecialOptions.find(
    (o) => o.active && o.type === "return" && o.id === selectedReturnOptionId,
  );
  if (specialOption) return specialOption;

  return (
    product.options.find(
      (o) => o.active && isReturnOption(o.category, o.code) && o.id === selectedReturnOptionId,
    ) ?? null
  );
}

function appendSelectedReturnOption(
  items: ProductCardLineItem[],
  selectedReturn: { id: string },
  amount: number,
  priceOverride?: number,
) {
  items.push({
    kind: "productOption",
    productOptionId: selectedReturn.id,
    qty: amount,
    ...(priceOverride === undefined ? {} : { priceOverride, subcontractorPriceOverride: priceOverride }),
  });
}

function findBaseProductOption(product: CatalogProduct) {
  return (
    product.options.find(
      (option) =>
        option.active &&
        !isInstallOption(option.category, option.code) &&
        !isReturnOption(option.category, option.code) &&
        !isXtraOption(option.category, option.code) &&
        !isExtraCheckboxOption(option.code),
    ) ??
    product.options.find((option) => option.active) ??
    null
  );
}

function findDemontOption(product: CatalogProduct) {
  return product.options.find((option) => normalizedUpper(option.code) === OPTION_CODES.DEMONT) ?? null;
}

function getAmount(card: SavedProductCard, product: CatalogProduct) {
  if (!product.allowQuantity && product.productType !== "PALLET") {
    return 1;
  }

  return Math.max(1, card.amount || 1);
}

function getHoursInput(card: SavedProductCard, product: CatalogProduct) {
  if (!product.allowHoursInput) return 1;
  return normalizeHoursInput(card.hoursInput || 1);
}

function appendCustomSectionItems(items: ProductCardLineItem[], card: SavedProductCard, product: CatalogProduct, qty: number, returnOnlyPriceOverride?: number) {
  for (const selection of card.customSectionSelections) {
    const section = product.customSections.find((item) => item.id === selection.sectionId);
    if (!section) continue;
    if (
      !isCustomSectionVisibleForDeliveryType({
        allowDeliveryTypes: product.allowDeliveryTypes,
        deliveryType: card.deliveryType,
        section,
      })
    ) {
      continue;
    }

    for (const optionId of selection.optionIds) {
      const option = section.options.find((item) => item.id === optionId);
      if (!option) continue;

      // Free sections still show in the calculator as 0 kr lines (qty 1, like
      // the stored OrderItem in buildOrderItemsFromCards).
      if (!section.usePrices) {
        items.push({
          kind: "customPrice",
          code: option.code || section.title,
          label: option.label,
          qty: 1,
          unitPrice: 0,
          subcontractorUnitPrice: 0,
        });
        continue;
      }

      const applyReturnOverride = section.useAsReturnOptions && returnOnlyPriceOverride !== undefined;

      items.push({
        kind: "customPrice",
        code: option.code || section.title,
        label: option.label,
        qty,
        unitPrice: applyReturnOverride ? returnOnlyPriceOverride : Number(option.price) || 0,
        subcontractorUnitPrice: applyReturnOverride ? returnOnlyPriceOverride : Number(option.subcontractorPrice) || 0,
      });
    }
  }
}

function appendAutoDeliveryPrice(
  items: ProductCardLineItem[],
  product: CatalogProduct,
  card: SavedProductCard,
  catalogSpecialOptions: CatalogSpecialOption[],
  useXtraDeliveryPricing: boolean,
) {
  const autoDeliveryPrice = normalizeProductAutoDeliveryPrice(
    product.autoDeliveryPrice,
  );

  if (!autoDeliveryPrice.enabled) {
    return;
  }

  if (autoDeliveryPrice.includeInXtraLogic && useXtraDeliveryPricing) {
    const xtraOption = findAutomaticXtraSpecialOption({
      catalogSpecialOptions,
      deliveryType: card.deliveryType,
    });

    if (xtraOption) {
      items.push({
        kind: "productOption",
        productOptionId: xtraOption.id,
        qty: 1,
      });
      return;
    }
  }

  items.push({
    kind: "customPrice",
    code: autoDeliveryPrice.code,
    label: autoDeliveryPrice.label,
    qty: 1,
    unitPrice: parsePrice(autoDeliveryPrice.price),
    subcontractorUnitPrice: parsePrice(autoDeliveryPrice.subcontractorPrice),
  });
}

// Extra services (utpakking etc.), size brackets and demontering. Shared by
// PHYSICAL and LABOR products so the checkboxes the card shows always price.
function appendExtraServiceItems(
  items: ProductCardLineItem[],
  card: SavedProductCard,
  product: CatalogProduct,
  amount: number,
  gates: {
    showExtras: boolean;
    showDemont: boolean;
    installSelected: boolean;
    demontOption: ReturnType<typeof findDemontOption>;
  },
) {
  // Size brackets (volume / weight) ride along in selectedExtraOptionIds but
  // are priced independently of the extras gate, and only the pricier of the
  // two is charged — see lib/booking/pricing/sizeBrackets.ts.
  const { sizeIds, otherIds } = splitSizeBracketOptionIds(product, card.selectedExtraOptionIds);

  if (gates.showExtras) {
    for (const id of otherIds) {
      // TV setup names the customer's TV provider.
      const option = product.options.find((o) => o.id === id);
      const label = option ? tvSetupLabel(option.label, option.code, card.tvSetup) : undefined;
      items.push({
        kind: "productOption",
        productOptionId: id,
        qty: amount,
        ...(option && label !== option.label ? { label } : {}),
      });
    }
  }

  const { chargeableId } = resolveSizeBracketCharge(product, sizeIds);
  for (const id of sizeIds) {
    items.push({
      kind: "productOption",
      productOptionId: id,
      qty: amount,
      // The waived bracket stays on the order (staff/drivers need the real
      // weight and volume) but carries no price.
      ...(id === chargeableId ? {} : { priceOverride: 0, subcontractorPriceOverride: 0 }),
    });
  }

  if (gates.showDemont && !gates.installSelected && card.demontEnabled && gates.demontOption) {
    items.push({
      kind: "productOption",
      productOptionId: gates.demontOption.id,
      qty: amount,
    });
  }
}

function buildItemsForCard(
  card: SavedProductCard,
  product: CatalogProduct,
  catalogSpecialOptions: CatalogSpecialOption[],
  useXtraDeliveryPricing: boolean,
  zeroBaseDeliveryPricesOver100Km: boolean,
  xtraPalletPrice: number,
  xtraPalletSubcontractorPrice: number,
  returnPricingState: ReturnPricingState,
): ProductCardLineItem[] {
  const items: ProductCardLineItem[] = [];
  const amount = getAmount(card, product);
  const hoursInput = getHoursInput(card, product);
  const deliveryTypeConfig = product.allowDeliveryTypes
    ? (product.deliveryTypes.find((dt) => dt.key === card.deliveryType) ?? null)
    : null;
  const installSelected = card.selectedInstallOptionIds.length > 0;
  const showInstallOptions = deliveryTypeConfig
    ? (deliveryTypeConfig.allowInstallOptions || installSelected)
    : (product.allowInstallOptions && (!product.allowDeliveryTypes || showsInstallOptions(card.deliveryType) || installSelected));
  const showReturnOptions = deliveryTypeConfig
    ? deliveryTypeConfig.allowReturnOptions
    : canApplyReturnOption({
        allowReturnOptions: product.allowReturnOptions,
        allowDeliveryTypes: product.allowDeliveryTypes,
        deliveryType: card.deliveryType,
      });
  const showExtras = deliveryTypeConfig
    ? (deliveryTypeConfig.allowExtraServices && !installSelected)
    : (product.allowExtraServices && (!product.allowDeliveryTypes || showsExtraCheckboxes(card.deliveryType)) && !installSelected);
  const showDemont = deliveryTypeConfig
    ? deliveryTypeConfig.allowExtraServices
    : (product.allowExtraServices && (!product.allowDeliveryTypes || showsExtraCheckboxes(card.deliveryType)));
  const demontOption = findDemontOption(product);
  const baseProductOption = findBaseProductOption(product);
  let returnOnlySelectedReturnPriceOverride: number | undefined;

  appendAutoDeliveryPrice(
    items,
    product,
    card,
    catalogSpecialOptions,
    useXtraDeliveryPricing,
  );

  if (product.allowDeliveryTypes && isTransportDeliveryType(card.deliveryType)) {
    const xtraOption = useXtraDeliveryPricing
      ? findAutomaticXtraSpecialOption({
          catalogSpecialOptions,
          deliveryType: card.deliveryType,
        })
      : null;
    const xtraDeliveryPrice = useXtraDeliveryPricing
      ? xtraOption
        ? parsePrice(xtraOption.effectiveCustomerPrice)
        : getProductDeliveryTypePrice({
            deliveryTypes: product.deliveryTypes,
            key: card.deliveryType,
            useXtraPrice: true,
          })
      : undefined;
    const xtraDeliverySubcontractorPrice = useXtraDeliveryPricing
      ? xtraOption
        ? parsePrice(xtraOption.subcontractorPrice)
        : getProductDeliveryTypePrice({
            deliveryTypes: product.deliveryTypes,
            key: card.deliveryType,
            useXtraPrice: true,
            subcontractor: true,
          })
      : undefined;
    const standardDeliveryPrice = getProductDeliveryTypePrice({
      deliveryTypes: product.deliveryTypes,
      key: card.deliveryType,
    });
    const standardDeliverySubcontractorPrice = getProductDeliveryTypePrice({
      deliveryTypes: product.deliveryTypes,
      key: card.deliveryType,
      subcontractor: true,
    });
    const deliveryTypeCode = getProductDeliveryTypeCode(product.deliveryTypes, card.deliveryType);
    const deliveryTypeLabel = getProductDeliveryTypeLabel(product.deliveryTypes, card.deliveryType);

    items.push({
      kind: "deliveryType",
      code: xtraDeliveryPrice !== undefined ? OPTION_CODES.XTRA : deliveryTypeCode,
      label: deliveryTypeLabel,
      qty: 1,
      unitPrice: shouldZeroBaseDeliveryPrice(card.deliveryType, useXtraDeliveryPricing, zeroBaseDeliveryPricesOver100Km)
        ? 0
        : (xtraDeliveryPrice ?? standardDeliveryPrice),
      subcontractorUnitPrice: shouldZeroBaseDeliveryPrice(card.deliveryType, useXtraDeliveryPricing, zeroBaseDeliveryPricesOver100Km)
        ? 0
        : (xtraDeliverySubcontractorPrice ?? standardDeliverySubcontractorPrice),
    });

    returnPricingState.hasTransportCovered = true;

    if (isDeliveryTypeWithExtraAmount(card.deliveryType) && amount > 1) {
      const extraAmountXtraOption = findAutomaticXtraSpecialOption({
        catalogSpecialOptions,
        deliveryType: card.deliveryType,
      });

      if (extraAmountXtraOption) {
        items.push({
          kind: "productOption",
          productOptionId: extraAmountXtraOption.id,
          qty: amount - 1,
        });
      }
    }
  }

  if (product.allowDeliveryTypes && card.deliveryType === DELIVERY_TYPES.INSTALL_ONLY) {
    const installOnlyPrice = useXtraDeliveryPricing
      ? getProductDeliveryTypePrice({
          deliveryTypes: product.deliveryTypes,
          key: card.deliveryType,
          useXtraPrice: true,
        })
      : getProductDeliveryTypePrice({
          deliveryTypes: product.deliveryTypes,
          key: card.deliveryType,
        });
    const installOnlySubcontractorPrice = useXtraDeliveryPricing
      ? getProductDeliveryTypePrice({
          deliveryTypes: product.deliveryTypes,
          key: card.deliveryType,
          useXtraPrice: true,
          subcontractor: true,
        })
      : getProductDeliveryTypePrice({
          deliveryTypes: product.deliveryTypes,
          key: card.deliveryType,
          subcontractor: true,
        });
    items.push({
      kind: "deliveryType",
      code: useXtraDeliveryPricing
        ? OPTION_CODES.XTRA
        : getProductDeliveryTypeCode(product.deliveryTypes, card.deliveryType),
      label: getProductDeliveryTypeLabel(product.deliveryTypes, card.deliveryType),
      qty: 1,
      unitPrice: shouldZeroBaseDeliveryPrice(
        card.deliveryType,
        useXtraDeliveryPricing,
        zeroBaseDeliveryPricesOver100Km,
      )
        ? 0
        : installOnlyPrice,
      subcontractorUnitPrice: shouldZeroBaseDeliveryPrice(
        card.deliveryType,
        useXtraDeliveryPricing,
        zeroBaseDeliveryPricesOver100Km,
      )
        ? 0
        : installOnlySubcontractorPrice,
    });
  }

  if (product.allowDeliveryTypes && isReturnOnlyDeliveryType(card.deliveryType)) {
    const shouldApplyReturnIn =
      !returnPricingState.hasTransportCovered &&
      !returnPricingState.hasReturnInApplied &&
      returnPricingState.returnInCardId === card.cardId;

    if (shouldApplyReturnIn) {
      const returnInPrice = getProductDeliveryTypePrice({
        deliveryTypes: product.deliveryTypes,
        key: card.deliveryType,
      });
      const returnInSubcontractorPrice = getProductDeliveryTypePrice({
        deliveryTypes: product.deliveryTypes,
        key: card.deliveryType,
        subcontractor: true,
      });
      const returnInLabel = getProductDeliveryTypeLabel(
        product.deliveryTypes,
        card.deliveryType,
      );
      const returnInCode = getProductDeliveryTypeCode(
        product.deliveryTypes,
        card.deliveryType,
      );

      items.push({
        kind: "deliveryType",
        code: returnInCode,
        label: returnInLabel,
        qty: 1,
        unitPrice: shouldZeroBaseDeliveryPrice(
          card.deliveryType,
          false,
          zeroBaseDeliveryPricesOver100Km,
        )
          ? 0
          : returnInPrice,
        subcontractorUnitPrice: shouldZeroBaseDeliveryPrice(
          card.deliveryType,
          false,
          zeroBaseDeliveryPricesOver100Km,
        )
          ? 0
          : returnInSubcontractorPrice,
      });

      returnPricingState.hasReturnInApplied = true;
      returnOnlySelectedReturnPriceOverride = 0;
    }
  }

  if (product.productType === "LABOR") {
    if (showInstallOptions && card.selectedInstallOptionIds.length > 0) {
      for (const id of card.selectedInstallOptionIds) {
        items.push({
          kind: "productOption",
          productOptionId: id,
          qty: hoursInput,
        });
      }
    } else if (!product.allowInstallOptions && baseProductOption) {
      items.push({
        kind: "productOption",
        productOptionId: baseProductOption.id,
        qty: hoursInput,
      });
    }

    appendExtraServiceItems(items, card, product, amount, { showExtras, showDemont, installSelected, demontOption });

    if (showReturnOptions && card.selectedReturnOptionId) {
      const selectedReturn = findSelectedReturnOption(product, catalogSpecialOptions, card.selectedReturnOptionId);

      if (!selectedReturn) {
        return items;
      }

      if (isReturnOnlyDeliveryType(card.deliveryType)) {
        appendSelectedReturnOption(
          items,
          selectedReturn,
          amount,
          returnOnlySelectedReturnPriceOverride,
        );
      } else {
        appendSelectedReturnOption(items, selectedReturn, amount);
      }
    }
    appendCustomSectionItems(items, card, product, 1, returnOnlySelectedReturnPriceOverride);
    return items;
  }

  if (product.productType === "PALLET") {
    if (showInstallOptions && card.selectedInstallOptionIds.length > 0) {
      for (const id of card.selectedInstallOptionIds) {
        items.push({
          kind: "productOption",
          productOptionId: id,
          qty: 1,
        });
      }
    } else if (!product.allowInstallOptions && baseProductOption) {
      items.push({
        kind: "productOption",
        productOptionId: baseProductOption.id,
        qty: 1,
      });
    }

    if (amount > 1 && ((showInstallOptions && card.selectedInstallOptionIds.length > 0) || (!product.allowInstallOptions && !!baseProductOption))) {
      items.push({
        kind: "customPrice",
        code: PALLET_EXTRA_CODE,
        label: PALLET_EXTRA_LABEL,
        qty: amount - 1,
        unitPrice: xtraPalletPrice,
        subcontractorUnitPrice: xtraPalletSubcontractorPrice,
      });
    }

    appendExtraServiceItems(items, card, product, amount, { showExtras, showDemont, installSelected, demontOption });

    appendCustomSectionItems(items, card, product, amount, returnOnlySelectedReturnPriceOverride);
    return items;
  }

  if (showInstallOptions) {
    for (const id of card.selectedInstallOptionIds) {
      // "— Other manufacturer" assembly shows the company the customer typed.
      const option = product.options.find((o) => o.id === id);
      const label = option ? otherManufacturerLabel(option.label, option.code, card.modelNumber) : undefined;
      items.push({
        kind: "productOption",
        productOptionId: id,
        qty: amount,
        ...(option && label !== option.label ? { label } : {}),
      });
    }
  }

  appendExtraServiceItems(items, card, product, amount, { showExtras, showDemont, installSelected, demontOption });

  if (showReturnOptions && card.selectedReturnOptionId) {
    const selectedReturn = findSelectedReturnOption(product, catalogSpecialOptions, card.selectedReturnOptionId);

    if (!selectedReturn) {
      return items;
    }

    if (isReturnOnlyDeliveryType(card.deliveryType)) {
      appendSelectedReturnOption(
        items,
        selectedReturn,
        amount,
        returnOnlySelectedReturnPriceOverride,
      );
    } else {
      appendSelectedReturnOption(items, selectedReturn, amount);
    }
  }

  appendCustomSectionItems(items, card, product, amount, returnOnlySelectedReturnPriceOverride);

  return items;
}

export function buildProductBreakdowns(
  cards: SavedProductCard[],
  catalogProducts: CatalogProduct[],
  catalogSpecialOptions: CatalogSpecialOption[],
  options?: BuildProductBreakdownsOptions,
): ProductBreakdown[] {
  const automaticXtraDeliveryCardIds = getAutomaticXtraDeliveryCardIds(cards, catalogProducts, {
    installOnlyVisitPricing: options?.installOnlyVisitPricing,
  });
  const forcedXtraDeliveryCardIds = options?.forcedXtraDeliveryCardIds ?? new Set<number>();

  const xtraDeliveryCardIds = new Set([...automaticXtraDeliveryCardIds, ...forcedXtraDeliveryCardIds]);
  const zeroBaseDeliveryPricesOver100Km = options?.zeroBaseDeliveryPricesOver100Km ?? false;
  const xtraPalletPrice = options?.xtraPalletPrice ?? 250;
  const xtraPalletSubcontractorPrice =
    options?.xtraPalletSubcontractorPrice ?? 0;
  const returnPricingState: ReturnPricingState = {
    hasTransportCovered: getOrderHasTransportCovered(cards, catalogProducts),
    hasReturnInApplied: false,
    returnInCardId: getReturnInCardId(cards, catalogProducts),
  };

  return cards.flatMap<ProductBreakdown>((card) => {
    if (card.wordpressImportReadOnly) {
      return [
        {
          productName: card.wordpressImportReadOnly.productName,
          readOnly: true,
          comment: card.wordpressImportReadOnly.comment,
          items: card.wordpressImportReadOnly.rows.map((row) => ({
            kind: "customPrice" as const,
            code: row.code ?? "WP_PRICE",
            label: row.label,
            qty: row.quantity,
            unitPrice: row.priceCents / 100,
            subcontractorUnitPrice: 0,
          })),
        },
      ];
    }

    if (!card.productId) return [];

    const product = catalogProducts.find((p) => p.id === card.productId && p.active) ?? null;

    if (!product) return [];

    return [
      {
        productName: (() => {
          if (product.productType !== "LABOR") return product.label;
          const hoursApply = card.selectedInstallOptionIds.length > 0 || !product.allowInstallOptions;
          return hoursApply ? `${product.label} (${getHoursInput(card, product)} h)` : product.label;
        })(),
        productModelNumber:
          (product.allowModelNumber || isModelNumberEnabled(product, card.deliveryType)) && card.modelNumber.trim()
            ? card.modelNumber.trim()
            : null,
        cardId: card.cardId,
        nulledLineKeysForCustomer: card.nulledLineKeysForCustomer ?? [],
        nulledLineKeysForSubcontractor: card.nulledLineKeysForSubcontractor ?? [],
        items: buildItemsForCard(
          card,
          product,
          catalogSpecialOptions,
          shouldUseXtraDeliveryPricing(xtraDeliveryCardIds, card.cardId),
          zeroBaseDeliveryPricesOver100Km,
          xtraPalletPrice,
          xtraPalletSubcontractorPrice,
          returnPricingState,
        ),
      },
    ];
  });
}
