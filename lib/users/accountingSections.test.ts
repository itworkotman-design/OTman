import { describe, expect, it } from "vitest";

import {
  ALL_ACCOUNTING_SECTIONS,
  enabledAccountingSections,
  normalizeAccountingSectionsInput,
} from "./accountingSections";

describe("enabledAccountingSections", () => {
  it("treats a section without a saved row as on (people who had Accounting before keep everything)", () => {
    expect(enabledAccountingSections([])).toEqual(["FINANCE", "INSURANCE", "NOTES"]);
  });

  it("leaves out the sections switched off", () => {
    expect(
      enabledAccountingSections([
        { section: "FINANCE", enabled: false },
        { section: "INSURANCE", enabled: true },
      ]),
    ).toEqual(["INSURANCE", "NOTES"]);
  });
});

describe("normalizeAccountingSectionsInput", () => {
  it("takes the full set, in a fixed order", () => {
    expect(
      normalizeAccountingSectionsInput([
        { section: "NOTES", enabled: true },
        { section: "FINANCE", enabled: false },
        { section: "INSURANCE", enabled: 1 },
      ]),
    ).toEqual([
      { section: "FINANCE", enabled: false },
      { section: "INSURANCE", enabled: true },
      { section: "NOTES", enabled: true },
    ]);
  });

  it("refuses a partial set or something that isn't a list", () => {
    expect(normalizeAccountingSectionsInput([{ section: "FINANCE", enabled: true }])).toBeNull();
    expect(normalizeAccountingSectionsInput("FINANCE")).toBeNull();
  });

  it("ignores unknown sections", () => {
    const rows = ALL_ACCOUNTING_SECTIONS.map((section) => ({ section, enabled: true }));
    expect(normalizeAccountingSectionsInput([...rows, { section: "PAYROLL", enabled: false }])).toEqual(rows);
  });
});
