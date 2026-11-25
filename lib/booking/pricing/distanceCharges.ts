// Kilometers that are free before the km lines kick in. Stores can get their
// own value: a per-user override (Membership.includedKm) or the price list's
// default (PriceListSettings.includedKm) — see resolveIncludedKm. Orders are
// frozen at the value they were priced with (OrderPricingSnapshot.includedKm).
export const DEFAULT_INCLUDED_KM = 20;
const MAX_INCLUDED_KM = 100;

// Orders created from this moment on pay for the full distance once it is over
// the included km (getFullChargeableKilometers). Orders created before it keep
// the old "only km above the included km" rule (getStartedChargeableKilometers),
// because the dashboard re-prices existing orders live from drivingDistance.
export const FULL_DISTANCE_KM_PRICING_FROM = new Date("2026-10-06T00:00:00+02:00");

// A whole number 0–100, or null when empty/invalid (= "not set").
export function normalizeIncludedKm(value: unknown): number | null {
  if (value == null) {
    return null;
  }

  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value.trim().replace(",", "."))
        : Number.NaN;

  if (!Number.isFinite(parsed)) {
    return null;
  }

  return Math.min(MAX_INCLUDED_KM, Math.max(0, Math.round(parsed)));
}

// User override first, then the price list's default, then 20.
export function resolveIncludedKm(
  override: unknown,
  priceListSettings: { includedKm?: unknown } | null | undefined,
): number {
  return (
    normalizeIncludedKm(override) ??
    normalizeIncludedKm(priceListSettings?.includedKm) ??
    DEFAULT_INCLUDED_KM
  );
}

// Old rule: every started kilometer above the included km.
export function getStartedChargeableKilometers(
  totalDistanceKm: number,
  includedKm: number = DEFAULT_INCLUDED_KM,
): number {
  if (!Number.isFinite(totalDistanceKm) || totalDistanceKm <= includedKm) {
    return 0;
  }

  const kilometersOverBase = totalDistanceKm - includedKm;

  return Math.ceil(kilometersOverBase - Number.EPSILON);
}

// New rule: free up to the included km, then every started kilometer of the
// whole distance.
export function getFullChargeableKilometers(
  totalDistanceKm: number,
  includedKm: number = DEFAULT_INCLUDED_KM,
): number {
  if (!Number.isFinite(totalDistanceKm) || totalDistanceKm <= includedKm) {
    return 0;
  }

  return Math.ceil(totalDistanceKm - Number.EPSILON);
}

// Orders without a (valid) creation date are new, unsaved orders.
export function usesFullDistanceKmPricing(
  createdAt: Date | string | null | undefined,
): boolean {
  if (createdAt == null) {
    return true;
  }

  const createdAtMs = new Date(createdAt).getTime();

  if (!Number.isFinite(createdAtMs)) {
    return true;
  }

  return createdAtMs >= FULL_DISTANCE_KM_PRICING_FROM.getTime();
}
