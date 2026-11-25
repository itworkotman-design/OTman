import {
  DEFAULT_INCLUDED_KM,
  getFullChargeableKilometers,
  getStartedChargeableKilometers,
} from "@/lib/booking/pricing/distanceCharges";
import { calculateExtraWorkFee } from "@/lib/booking/pricing/hardcodedFees";
import {
  CUSTOM_DEVIATION_CODE,
  getDeviationFeeOption,
  type DeviationFeeOption,
} from "@/lib/booking/pricing/deviationFees";
import type { ProductBreakdown } from "@/lib/booking/pricing/types";
import type { PriceListSettings } from "@/lib/products/priceListSettings";

type ExtraPickupInput = {
  address: string;
};

export function parseDistanceKm(value: string) {
  const normalized = value.trim().replace(",", ".");
  const match = normalized.match(/-?\d+(?:\.\d+)?/);

  if (!match) {
    return 0;
  }

  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function parsePriceSetting(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function getDeviationPriceSetting(
  settings: PriceListSettings,
  deviationFee: DeviationFeeOption,
) {
  const setting = settings.deviations[deviationFee.code];

  return {
    customerPrice: parsePriceSetting(
      setting?.price ?? String(deviationFee.price),
    ),
    subcontractorPrice: parsePriceSetting(
      setting?.subcontractorPrice ?? String(deviationFee.subcontractorPrice),
    ),
  };
}

export function buildCalculatorBreakdownsWithOrderExtras(params: {
  productBreakdowns: ProductBreakdown[];
  priceListSettings: PriceListSettings;
  deviation: string;
  drivingDistance: string;
  expressDelivery: boolean;
  extraWorkMinutes: number;
  feeAddToOrder: boolean;
  feeExtraWork: boolean;
  extraPickups: ExtraPickupInput[];
  shouldUseNativeDistancePricing: boolean;
  // false for orders created before FULL_DISTANCE_KM_PRICING_FROM (see
  // usesFullDistanceKmPricing); new orders pay for the full distance over 20 km.
  useFullDistanceKmPricing?: boolean;
  // Free km before the km lines apply (store/price-list setting, frozen on
  // the order's pricing snapshot). Default: DEFAULT_INCLUDED_KM (20).
  includedKm?: number;
  nulledOrderExtraKeysForCustomer?: string[];
  nulledOrderExtraKeysForSubcontractor?: string[];
  customDeviationPrice?: number | null;
  customDeviationSubcontractorPrice?: number | null;
  customDeviationDescription?: string | null;
}) {
  const {
    productBreakdowns,
    priceListSettings,
    deviation,
    drivingDistance,
    expressDelivery,
    extraWorkMinutes,
    feeAddToOrder,
    feeExtraWork,
    extraPickups,
    shouldUseNativeDistancePricing,
    useFullDistanceKmPricing = true,
    includedKm = DEFAULT_INCLUDED_KM,
    nulledOrderExtraKeysForCustomer = [],
    nulledOrderExtraKeysForSubcontractor = [],
    customDeviationPrice,
    customDeviationSubcontractorPrice,
    customDeviationDescription,
  } = params;
  const nextBreakdowns = [...productBreakdowns];
  const extraItems: ProductBreakdown["items"] = [];
  const totalDistanceKm = shouldUseNativeDistancePricing
    ? parseDistanceKm(drivingDistance)
    : 0;
  const chargeableDistanceKm = useFullDistanceKmPricing
    ? getFullChargeableKilometers(totalDistanceKm, includedKm)
    : getStartedChargeableKilometers(totalDistanceKm, includedKm);
  const kmFrom21Qty =
    totalDistanceKm > includedKm && totalDistanceKm <= 100
      ? chargeableDistanceKm
      : 0;
  const kmOver100Qty = totalDistanceKm > 100 ? chargeableDistanceKm : 0;
  const kmFrom21Price = parsePriceSetting(priceListSettings.kmFrom21.price);
  const kmFrom21SubcontractorPrice = parsePriceSetting(
    priceListSettings.kmFrom21.subcontractorPrice,
  );
  const kmOver100Price = parsePriceSetting(priceListSettings.kmOver100.price);
  const kmOver100SubcontractorPrice = parsePriceSetting(
    priceListSettings.kmOver100.subcontractorPrice,
  );
  const extraWorkPricePerBlock = parsePriceSetting(priceListSettings.extraWork.price);
  const extraWorkSubcontractorPricePerBlock = parsePriceSetting(
    priceListSettings.extraWork.subcontractorPrice,
  );
  const extraWorkFee = feeExtraWork
    ? calculateExtraWorkFee(extraWorkMinutes, extraWorkPricePerBlock)
    : { blocks: 0, price: 0 };
  const deviationFee = getDeviationFeeOption(deviation);
  const expressDeliveryPrice = parsePriceSetting(
    priceListSettings.expressDelivery.price,
  );
  const expressDeliverySubcontractorPrice = parsePriceSetting(
    priceListSettings.expressDelivery.subcontractorPrice,
  );

  if (expressDelivery && Number.isFinite(expressDeliveryPrice)) {
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.expressDelivery.code,
      label: priceListSettings.expressDelivery.description,
      qty: 1,
      unitPrice: expressDeliveryPrice,
      subcontractorUnitPrice: expressDeliverySubcontractorPrice,
    });
  }

  const extraPickupCount = extraPickups.filter(
    (pickup) => pickup.address.trim().length > 0,
  ).length;
  const extraPickupPrice = parsePriceSetting(priceListSettings.extraPickup.price);
  const extraPickupSubcontractorPrice = parsePriceSetting(
    priceListSettings.extraPickup.subcontractorPrice,
  );

  if (extraPickupCount > 0 && Number.isFinite(extraPickupPrice)) {
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.extraPickup.code,
      label: priceListSettings.extraPickup.description,
      qty: extraPickupCount,
      unitPrice: extraPickupPrice,
      subcontractorUnitPrice: extraPickupSubcontractorPrice,
    });
  }

  if (kmFrom21Qty > 0 && Number.isFinite(kmFrom21Price)) {
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.kmFrom21.code,
      label: priceListSettings.kmFrom21.description,
      qty: kmFrom21Qty,
      unitPrice: kmFrom21Price,
      subcontractorUnitPrice: kmFrom21SubcontractorPrice,
    });
  }

  if (kmOver100Qty > 0 && Number.isFinite(kmOver100Price)) {
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.kmOver100.code,
      label: priceListSettings.kmOver100.description,
      qty: kmOver100Qty,
      unitPrice: kmOver100Price,
      subcontractorUnitPrice: kmOver100SubcontractorPrice,
    });
  }

  if (deviationFee) {
    const deviationPrices = getDeviationPriceSetting(
      priceListSettings,
      deviationFee,
    );
    const isCustomDeviationFee = deviationFee.code === CUSTOM_DEVIATION_CODE;
    const customerPrice =
      isCustomDeviationFee && customDeviationPrice != null
        ? customDeviationPrice
        : deviationPrices.customerPrice;
    const subcontractorPrice =
      isCustomDeviationFee && customDeviationSubcontractorPrice != null
        ? customDeviationSubcontractorPrice
        : deviationPrices.subcontractorPrice;
    const trimmedCustomDeviationDescription =
      isCustomDeviationFee ? customDeviationDescription?.trim() : undefined;
    const label = trimmedCustomDeviationDescription || deviationFee.englishLabel;

    extraItems.push({
      kind: "customPrice",
      code: deviationFee.code,
      label,
      qty: 1,
      unitPrice: customerPrice,
      subcontractorUnitPrice: subcontractorPrice,
    });
  } else if (deviation && deviation.trim()) {
    extraItems.push({
      kind: "customPrice",
      code: "CUSTOM_DEVIATION",
      label: deviation.trim(),
      qty: 1,
      unitPrice: 0,
      subcontractorUnitPrice: 0,
    });
  }

  if (extraWorkFee.blocks > 0) {
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.extraWork.code,
      label: `${priceListSettings.extraWork.description} x${extraWorkFee.blocks}`,
      qty: 1,
      unitPrice: extraWorkFee.price,
      subcontractorUnitPrice: extraWorkFee.blocks * extraWorkSubcontractorPricePerBlock,
    });
  }

  if (feeAddToOrder) {
    const addToOrderPrice = parsePriceSetting(priceListSettings.addToOrder.price);
    const addToOrderSubcontractorPrice = parsePriceSetting(
      priceListSettings.addToOrder.subcontractorPrice,
    );
    extraItems.push({
      kind: "customPrice",
      code: priceListSettings.addToOrder.code,
      label: priceListSettings.addToOrder.description,
      qty: 1,
      unitPrice: addToOrderPrice,
      subcontractorUnitPrice: addToOrderSubcontractorPrice,
    });
  }

  if (extraItems.length > 0) {
    nextBreakdowns.push({
      productName: "Order extras",
      items: extraItems,
      isOrderExtras: true,
      nulledLineKeysForCustomer: nulledOrderExtraKeysForCustomer,
      nulledLineKeysForSubcontractor: nulledOrderExtraKeysForSubcontractor,
    });
  }

  return nextBreakdowns;
}
