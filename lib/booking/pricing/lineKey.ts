import { OPTION_CODES } from "@/lib/booking/constants";

// Stable identifier for a single priced line within a product card, used to
// key manual "null this line" selections. Must be computed the same way on
// both sides that build line items independently from the same card fields:
// the live calculator (ProductCardLineItem, see fromProductCards.ts/engine.ts)
// and the persisted order items (BuiltOrderItem, see buildOrderItemsFromCards.ts).
// Prefer the option id (stable, unique) and fall back to the code (used by
// delivery-type/custom-price/auto-delivery lines, which have no option id).
export function computeLineKey(input: {
  optionId?: string | null;
  code?: string | null;
}): string | null {
  if (input.optionId) return `opt:${input.optionId}`;
  if (input.code) return `code:${input.code}`;
  return null;
}

// rawData.source tags (buildOrderItemsFromCards) for stored lines the
// calculator keys by code even though the stored item carries an option id.
export const DELIVERY_TYPE_PRICE_SOURCE = "delivery_type_price";
export const CUSTOM_SECTION_SOURCE = "custom_section";

function getRawDataSource(rawData: unknown) {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) return null;
  const source = (rawData as Record<string, unknown>).source;
  return typeof source === "string" ? source : null;
}

// The line key of a stored order item, matching the key the calculator gave
// the same line (so "Set to 0" choices apply to the stored line too):
// - the delivery-type line is a `deliveryType` line in the calculator, keyed
//   code:XTRA whenever it's priced from the catalog XTRA option (the stored
//   item keeps that option's id, which only says it's the XTRA case);
// - custom-section lines are `customPrice` lines in the calculator, keyed by
//   their code (option code or section title).
export function computeOrderItemLineKey(item: {
  optionId?: string | null;
  optionCode?: string | null;
  rawData?: unknown;
}): string | null {
  const source = getRawDataSource(item.rawData);

  if (source === DELIVERY_TYPE_PRICE_SOURCE) {
    return item.optionId ? `code:${OPTION_CODES.XTRA}` : computeLineKey({ code: item.optionCode });
  }

  if (source === CUSTOM_SECTION_SOURCE) {
    return computeLineKey({ code: item.optionCode });
  }

  return computeLineKey({ optionId: item.optionId, code: item.optionCode });
}
