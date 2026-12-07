import { describe, expect, it } from "vitest";
import { parseSearchMode, searchLimitsFor } from "./searchLimits";

describe("searchLimitsFor", () => {
  it("keeps the dropdown's small caps", () => {
    expect(searchLimitsFor("dropdown")).toEqual({
      treeTextMatch: 20,
      treeResults: 30,
      contentCandidates: 25,
      contentMatches: 20,
    });
  });

  it("gives the results page much larger caps than the dropdown", () => {
    const dropdown = searchLimitsFor("dropdown");
    const page = searchLimitsFor("page");
    expect(page.treeTextMatch).toBeGreaterThanOrEqual(dropdown.treeTextMatch * 5);
    expect(page.treeResults).toBeGreaterThanOrEqual(dropdown.treeResults * 5);
    expect(page.contentCandidates).toBeGreaterThanOrEqual(dropdown.contentCandidates * 5);
    expect(page.contentMatches).toBeGreaterThanOrEqual(dropdown.contentMatches * 5);
  });

  it("never returns more tree results than the two text queries can produce", () => {
    for (const mode of ["dropdown", "page"] as const) {
      const limits = searchLimitsFor(mode);
      expect(limits.treeResults).toBeLessThanOrEqual(limits.treeTextMatch * 2);
    }
  });
});

describe("parseSearchMode", () => {
  it("is 'page' only for the exact value", () => {
    expect(parseSearchMode("page")).toBe("page");
  });

  it.each([null, "", "dropdown", "PAGE", "full", "1"])("falls back to dropdown for %s", (value) => {
    expect(parseSearchMode(value)).toBe("dropdown");
  });
});
