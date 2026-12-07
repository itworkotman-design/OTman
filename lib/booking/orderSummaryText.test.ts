import { describe, expect, it } from "vitest";
import { buildOrderSummaryLines, buildOrderSummaryText } from "./orderSummaryText";

const order = {
  orderNumber: "11231157760",
  deliveryDate: "2026-12-07",
  timeWindow: "16:00-21:00",
  deliveryAddress: "Eilert Sundts gate 21, 0259 Oslo, Norge",
  phone: "91589704",
  email: "kunde@example.com",
  description: "Hent gammel vaskemaskin\nRing 30 min før",
};

describe("buildOrderSummaryText", () => {
  it("lists the order details in order, one per line, with the description inline and its own line breaks kept", () => {
    expect(buildOrderSummaryText(order, "nb")).toBe(
      [
        "Ordrenummer: 11231157760",
        "Leveringsdato: 07.12.2026",
        "Tidsvindu: 16:00-21:00",
        "Leveringsadresse: Eilert Sundts gate 21, 0259 Oslo, Norge",
        "Kundens telefon: 91589704",
        "Kundens e-post: kunde@example.com",
        "Beskrivelse: Hent gammel vaskemaskin",
        "Ring 30 min før",
      ].join("\n"),
    );
  });

  it("starts with the order ID when the order has one", () => {
    expect(buildOrderSummaryText({ ...order, displayId: 24113 }, "nb").split("\n").slice(0, 2)).toEqual([
      "Bestillings-ID: 24113",
      "Ordrenummer: 11231157760",
    ]);
  });

  it("uses English labels for the English UI", () => {
    expect(buildOrderSummaryText(order, "en").split("\n").slice(0, 2)).toEqual([
      "Order number: 11231157760",
      "Delivery date: 07.12.2026",
    ]);
  });

  it("leaves out fields that are empty", () => {
    expect(
      buildOrderSummaryText(
        { ...order, email: "  ", description: "", timeWindow: null },
        "nb",
      ),
    ).toBe(
      [
        "Ordrenummer: 11231157760",
        "Leveringsdato: 07.12.2026",
        "Leveringsadresse: Eilert Sundts gate 21, 0259 Oslo, Norge",
        "Kundens telefon: 91589704",
      ].join("\n"),
    );
  });

  it("normalizes Windows line breaks in the description", () => {
    expect(buildOrderSummaryText({ ...order, description: "Linje 1\r\nLinje 2" }, "nb")).toMatch(
      /Beskrivelse: Linje 1\nLinje 2$/,
    );
  });

  it("returns an empty string when nothing is filled in", () => {
    expect(
      buildOrderSummaryText(
        { orderNumber: "", deliveryDate: "", timeWindow: "", deliveryAddress: "", phone: "", email: "", description: "" },
        "nb",
      ),
    ).toBe("");
  });
});

describe("buildOrderSummaryLines", () => {
  it("lists every field in order, empty ones included", () => {
    const lines = buildOrderSummaryLines({ ...order, email: "  ", timeWindow: null }, "en");
    expect(lines.map((line) => [line.key, line.value])).toEqual([
      ["displayId", ""],
      ["orderNumber", "11231157760"],
      ["deliveryDate", "07.12.2026"],
      ["timeWindow", ""],
      ["deliveryAddress", "Eilert Sundts gate 21, 0259 Oslo, Norge"],
      ["phone", "91589704"],
      ["email", ""],
      ["description", "Hent gammel vaskemaskin\nRing 30 min før"],
    ]);
  });

  it("marks only the order ID as auto-assigned", () => {
    const lines = buildOrderSummaryLines(order, "nb");
    expect(lines.filter((line) => line.autoAssigned).map((line) => line.key)).toEqual(["displayId"]);
    expect(lines[0].label).toBe("Bestillings-ID");
  });
});
