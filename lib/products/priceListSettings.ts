import { DEVIATION_FEE_OPTIONS } from "@/lib/booking/pricing/deviationFees";
import {
  DEFAULT_INCLUDED_KM,
  normalizeIncludedKm,
} from "@/lib/booking/pricing/distanceCharges";
import { WEIGHT_CLASSES, type WeightClass } from "@/lib/products/weightClass";

const SETTINGS_PREFIX = "__PRICE_LIST_SETTINGS__:";

export type PriceListChargeSetting = {
  code: string;
  description: string;
  price: string;
  subcontractorPrice: string;
};

export type PriceListSettings = {
  extraPickup: PriceListChargeSetting;
  expressDelivery: PriceListChargeSetting;
  xtraPallet: PriceListChargeSetting;
  kmFrom21: PriceListChargeSetting;
  kmOver100: PriceListChargeSetting;
  // Free km before kmFrom21 applies — the default for every user on this
  // list without their own Membership.includedKm (see resolveIncludedKm).
  // A list stored before this existed reads as DEFAULT_INCLUDED_KM (20).
  includedKm: number;
  extraWork: PriceListChargeSetting;
  addToOrder: PriceListChargeSetting;
  // Per chargeable floor above the included level, when there's no lift.
  // Optional/additive: only set by price lists that price floor access
  // (currently just the website white-goods flow) — existing price lists
  // simply never populate it.
  floorSurcharge: PriceListChargeSetting;
  // A delivery-only list (e.g. website parcel/pallet) holds products that are
  // priced purely by their delivery types — no install options. The editor
  // then adds products without an option row, linked via PriceListProduct.
  // Off by default; a list stored before this existed has no such key.
  deliveryOnly: boolean;
  deviations: Record<string, PriceListChargeSetting>;
  // Website lists: the no-lift floor surcharge (per chargeable floor, priced
  // by the order's heaviest item) and the return price (per item), each by
  // weight class — see lib/booking/pricing/websiteWeightClass.ts. null = off:
  // the flat floorSurcharge above and each return option's own price apply.
  weightClassPricing: WeightClassPricing | null;
};

export type WeightClassPricing = {
  floorSurcharge: Record<WeightClass, PriceListChargeSetting>;
  returnPrice: Record<WeightClass, PriceListChargeSetting>;
};

type PriceListChargeSettingInput = {
  code?: unknown;
  description?: unknown;
  price?: unknown;
  subcontractorPrice?: unknown;
};

function createDefaultChargeSetting(
  code: string,
  description: string,
  price = "0",
  subcontractorPrice = "0",
): PriceListChargeSetting {
  return {
    code,
    description,
    price,
    subcontractorPrice,
  };
}

export function createDefaultPriceListSettings(): PriceListSettings {
  return {
    extraPickup: createDefaultChargeSetting(
      "EXTRA_PICKUP",
      "Extra pickup location",
    ),
    expressDelivery: createDefaultChargeSetting(
      "EXPRESS_DELIVERY",
      "Express delivery",
    ),
    xtraPallet: createDefaultChargeSetting(
      "PALLXTRAS1",
      "Ekstra pall",
      "250",
    ),
    kmFrom21: createDefaultChargeSetting(
      "KM_FROM_21",
      "Per km when distance is 21–100 km",
    ),
    kmOver100: createDefaultChargeSetting(
      "KM_OVER_100",
      "Per km when distance is over 100 km",
    ),
    includedKm: DEFAULT_INCLUDED_KM,
    extraWork: createDefaultChargeSetting(
      "XTRAARBEID",
      "Extra work fee per started 20 min",
      "150",
      "0",
    ),
    addToOrder: createDefaultChargeSetting(
      "ADDORDER",
      "Gebyr for tillegg av bestilling",
      "99",
      "0",
    ),
    floorSurcharge: createDefaultChargeSetting(
      "FLOOR_SURCHARGE",
      "Floor surcharge per chargeable floor, no lift",
    ),
    deliveryOnly: false,
    weightClassPricing: null,
    deviations: Object.fromEntries(
      DEVIATION_FEE_OPTIONS.map((option) => [
        option.code,
        createDefaultChargeSetting(
          option.code,
          option.englishLabel,
          String(option.price),
          String(option.subcontractorPrice),
        ),
      ]),
    ),
  };
}

function toTextString(value: unknown, fallback: string) {
  if (typeof value !== "string") {
    return fallback;
  }

  const trimmed = value.trim();
  return trimmed || fallback;
}

function toPriceString(value: unknown, fallback: string) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return String(value);
  }

  if (typeof value !== "string") return fallback;

  const trimmed = value.trim();
  if (!trimmed) return fallback;

  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? String(parsed) : fallback;
}

function normalizeChargeSetting(
  input: PriceListChargeSettingInput | null | undefined,
  defaults: PriceListChargeSetting,
): PriceListChargeSetting {
  return {
    code: toTextString(input?.code, defaults.code),
    description: toTextString(input?.description, defaults.description),
    price: toPriceString(input?.price, defaults.price),
    subcontractorPrice: toPriceString(
      input?.subcontractorPrice,
      defaults.subcontractorPrice,
    ),
  };
}

export function createDefaultWeightClassPricing(): WeightClassPricing {
  const byClass = (code: string, description: string) =>
    Object.fromEntries(
      WEIGHT_CLASSES.map((weightClass) => [
        weightClass,
        // Same description for every class: it's the line's label, and the
        // website translates it by that text (websiteLineLabels.ts).
        createDefaultChargeSetting(`${code}_${weightClass}`, description),
      ]),
    ) as Record<WeightClass, PriceListChargeSetting>;
  return {
    floorSurcharge: byClass("FLOOR_SURCHARGE", "Floor surcharge per chargeable floor, no lift"),
    returnPrice: byClass("RETURN", "Return for recycling"),
  };
}

function normalizeWeightClassPricing(input: unknown): WeightClassPricing | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const source = input as Partial<Record<keyof WeightClassPricing, unknown>>;
  const defaults = createDefaultWeightClassPricing();
  const byClass = (raw: unknown, fallback: Record<WeightClass, PriceListChargeSetting>) => {
    const values = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, PriceListChargeSettingInput>) : {};
    return Object.fromEntries(
      WEIGHT_CLASSES.map((weightClass) => [weightClass, normalizeChargeSetting(values[weightClass], fallback[weightClass])]),
    ) as Record<WeightClass, PriceListChargeSetting>;
  };
  return {
    floorSurcharge: byClass(source.floorSurcharge, defaults.floorSurcharge),
    returnPrice: byClass(source.returnPrice, defaults.returnPrice),
  };
}

function normalizeDeviationSettings(
  input: unknown,
  defaults: Record<string, PriceListChargeSetting>,
) {
  const source =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, PriceListChargeSettingInput | undefined>)
      : {};

  return Object.fromEntries(
    Object.entries(defaults).map(([code, defaultSetting]) => [
      code,
      normalizeChargeSetting(source[code], defaultSetting),
    ]),
  );
}

export function normalizePriceListSettings(
  input: Partial<PriceListSettings> | null | undefined,
): PriceListSettings {
  const defaults = createDefaultPriceListSettings();
  const legacyInput = (input ?? {}) as {
    extraPickupPrice?: unknown;
    kmPrice?: unknown;
  };
  const legacyKmPrice = toPriceString(legacyInput.kmPrice, defaults.kmFrom21.price);

  return {
    extraPickup: normalizeChargeSetting(
      input?.extraPickup
        ? input.extraPickup
        : {
            price: legacyInput.extraPickupPrice,
          },
      defaults.extraPickup,
    ),
    expressDelivery: normalizeChargeSetting(
      input?.expressDelivery,
      defaults.expressDelivery,
    ),
    xtraPallet: normalizeChargeSetting(
      input?.xtraPallet,
      defaults.xtraPallet,
    ),
    kmFrom21: normalizeChargeSetting(
      input?.kmFrom21
        ? input.kmFrom21
        : {
            price: legacyInput.kmPrice,
          },
      defaults.kmFrom21,
    ),
    kmOver100: normalizeChargeSetting(
      input?.kmOver100
        ? input.kmOver100
        : {
            price: legacyKmPrice,
      },
      defaults.kmOver100,
    ),
    includedKm: normalizeIncludedKm(input?.includedKm) ?? defaults.includedKm,
    extraWork: normalizeChargeSetting(input?.extraWork, defaults.extraWork),
    addToOrder: normalizeChargeSetting(input?.addToOrder, defaults.addToOrder),
    floorSurcharge: normalizeChargeSetting(
      input?.floorSurcharge,
      defaults.floorSurcharge,
    ),
    deliveryOnly: input?.deliveryOnly === true,
    weightClassPricing: normalizeWeightClassPricing(input?.weightClassPricing),
    deviations: normalizeDeviationSettings(
      input?.deviations,
      defaults.deviations,
    ),
  };
}

export function parsePriceListSettings(description: string | null | undefined) {
  const raw = (description ?? "").trim();

  if (!raw.startsWith(SETTINGS_PREFIX)) {
    return createDefaultPriceListSettings();
  }

  try {
    const parsed = JSON.parse(raw.slice(SETTINGS_PREFIX.length)) as
      | Partial<PriceListSettings>
      | null;

    return normalizePriceListSettings(parsed);
  } catch {
    return createDefaultPriceListSettings();
  }
}

export function serializePriceListSettings(settings: PriceListSettings) {
  return `${SETTINGS_PREFIX}${JSON.stringify(
    normalizePriceListSettings(settings),
  )}`;
}
