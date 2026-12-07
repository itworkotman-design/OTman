import { describe, expect, it } from "vitest";
import { computeLineKey, computeOrderItemLineKey } from "./lineKey";

describe("computeLineKey", () => {
  it("prefers the option id, then the code", () => {
    expect(computeLineKey({ optionId: "o-1", code: "X" })).toBe("opt:o-1");
    expect(computeLineKey({ code: "X" })).toBe("code:X");
    expect(computeLineKey({})).toBeNull();
  });
});

describe("computeOrderItemLineKey", () => {
  it("keys an ordinary stored option line like the calculator does (by option id)", () => {
    expect(
      computeOrderItemLineKey({ optionId: "install-1", optionCode: "INSTALL", rawData: { description: "Install" } }),
    ).toBe("opt:install-1");
  });

  it("keys a delivery-type line priced from the catalog XTRA option as code:XTRA, like the calculator's deliveryType line", () => {
    expect(
      computeOrderItemLineKey({
        optionId: "xtra-option-1",
        optionCode: "XTRA_INDOOR",
        rawData: { source: "delivery_type_price" },
      }),
    ).toBe("code:XTRA");
  });

  it("keys a delivery-type line without an XTRA option by its stored code", () => {
    expect(
      computeOrderItemLineKey({ optionId: null, optionCode: "INDOOR", rawData: { source: "delivery_type_price" } }),
    ).toBe("code:INDOOR");
  });

  it("keys a custom-section line by its code, like the calculator's customPrice line", () => {
    expect(
      computeOrderItemLineKey({
        optionId: "section-option-1",
        optionCode: "GLASS",
        rawData: { source: "custom_section", code: "GLASS" },
      }),
    ).toBe("code:GLASS");
  });
});
