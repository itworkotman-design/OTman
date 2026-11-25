import { describe, expect, it } from "vitest";

import {
  DEFAULT_INCLUDED_KM,
  FULL_DISTANCE_KM_PRICING_FROM,
  getFullChargeableKilometers,
  getStartedChargeableKilometers,
  normalizeIncludedKm,
  resolveIncludedKm,
  usesFullDistanceKmPricing,
} from "./distanceCharges";

describe("custom included km", () => {
  it("defaults to 20 km", () => {
    expect(DEFAULT_INCLUDED_KM).toBe(20);
  });

  it("is free up to the included km, then bills the whole distance", () => {
    expect(getFullChargeableKilometers(28, 28)).toBe(0);
    expect(getFullChargeableKilometers(28.01, 28)).toBe(29);
    expect(getFullChargeableKilometers(29, 28)).toBe(29);
    expect(getFullChargeableKilometers(15, 15)).toBe(0);
    expect(getFullChargeableKilometers(16, 15)).toBe(16);
  });

  it("the old rule bills only the km above the included km", () => {
    expect(getStartedChargeableKilometers(30, 28)).toBe(2);
    expect(getStartedChargeableKilometers(28, 28)).toBe(0);
  });
});

describe("normalizeIncludedKm", () => {
  it("accepts whole numbers 0-100 from numbers and strings", () => {
    expect(normalizeIncludedKm(28)).toBe(28);
    expect(normalizeIncludedKm("15")).toBe(15);
    expect(normalizeIncludedKm(0)).toBe(0);
    expect(normalizeIncludedKm(100)).toBe(100);
  });

  it("rounds and clamps", () => {
    expect(normalizeIncludedKm(21.6)).toBe(22);
    expect(normalizeIncludedKm(150)).toBe(100);
    expect(normalizeIncludedKm(-5)).toBe(0);
  });

  it("returns null for empty or invalid values", () => {
    expect(normalizeIncludedKm(null)).toBeNull();
    expect(normalizeIncludedKm(undefined)).toBeNull();
    expect(normalizeIncludedKm("")).toBeNull();
    expect(normalizeIncludedKm("abc")).toBeNull();
    expect(normalizeIncludedKm(Number.NaN)).toBeNull();
  });
});

describe("resolveIncludedKm", () => {
  it("uses the user override first", () => {
    expect(resolveIncludedKm(28, { includedKm: 25 })).toBe(28);
  });

  it("falls back to the price list, then to 20", () => {
    expect(resolveIncludedKm(null, { includedKm: 25 })).toBe(25);
    expect(resolveIncludedKm(undefined, null)).toBe(20);
    expect(resolveIncludedKm(null, {})).toBe(20);
  });
});

describe("getStartedChargeableKilometers", () => {
  it("returns 0 at or below the included 20 km", () => {
    expect(getStartedChargeableKilometers(20)).toBe(0);
    expect(getStartedChargeableKilometers(19.99)).toBe(0);
  });

  it("charges the first started kilometer above 20 km", () => {
    expect(getStartedChargeableKilometers(20.01)).toBe(1);
    expect(getStartedChargeableKilometers(20.95)).toBe(1);
    expect(getStartedChargeableKilometers(21)).toBe(1);
  });

  it("rounds up each additional started kilometer above 20 km", () => {
    expect(getStartedChargeableKilometers(21.01)).toBe(2);
    expect(getStartedChargeableKilometers(21.95)).toBe(2);
    expect(getStartedChargeableKilometers(100.2)).toBe(81);
  });
});

describe("getFullChargeableKilometers", () => {
  it("returns 0 at or below the free 20 km", () => {
    expect(getFullChargeableKilometers(0)).toBe(0);
    expect(getFullChargeableKilometers(19)).toBe(0);
    expect(getFullChargeableKilometers(20)).toBe(0);
    expect(getFullChargeableKilometers(Number.NaN)).toBe(0);
  });

  it("charges every started kilometer of the full distance once over 20 km", () => {
    expect(getFullChargeableKilometers(20.01)).toBe(21);
    expect(getFullChargeableKilometers(21)).toBe(21);
    expect(getFullChargeableKilometers(29.4)).toBe(30);
    expect(getFullChargeableKilometers(30)).toBe(30);
    expect(getFullChargeableKilometers(130)).toBe(130);
  });
});

describe("usesFullDistanceKmPricing", () => {
  it("uses the new rule for orders without a creation date (not yet saved)", () => {
    expect(usesFullDistanceKmPricing(undefined)).toBe(true);
    expect(usesFullDistanceKmPricing(null)).toBe(true);
    expect(usesFullDistanceKmPricing("not a date")).toBe(true);
  });

  it("keeps the old rule for orders created before the cutoff", () => {
    const before = new Date(FULL_DISTANCE_KM_PRICING_FROM.getTime() - 1);
    expect(usesFullDistanceKmPricing(before)).toBe(false);
    expect(usesFullDistanceKmPricing(before.toISOString())).toBe(false);
  });

  it("uses the new rule for orders created at or after the cutoff", () => {
    expect(usesFullDistanceKmPricing(FULL_DISTANCE_KM_PRICING_FROM)).toBe(true);
    expect(
      usesFullDistanceKmPricing(
        new Date(FULL_DISTANCE_KM_PRICING_FROM.getTime() + 60_000).toISOString(),
      ),
    ).toBe(true);
  });
});
