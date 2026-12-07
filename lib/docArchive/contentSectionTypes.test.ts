import { describe, expect, it } from "vitest";
import { ADDABLE_CONTENT_SECTION_TYPES, isAddableContentSectionType } from "./contentSectionTypes";

describe("addable archive content section types", () => {
  it("offers Text, and no longer Title or Text fields", () => {
    expect(ADDABLE_CONTENT_SECTION_TYPES).toContain("TEXT");
    expect(ADDABLE_CONTENT_SECTION_TYPES).not.toContain("TITLE");
    expect(ADDABLE_CONTENT_SECTION_TYPES).not.toContain("TEXT_FIELDS");
  });

  it("lists Text first, then the remaining types", () => {
    expect(ADDABLE_CONTENT_SECTION_TYPES).toEqual(["TEXT", "IMAGES", "FILES", "SPREADSHEET", "YOUTUBE"]);
  });

  it("rejects the retired types and anything unknown when creating a section", () => {
    expect(isAddableContentSectionType("TEXT")).toBe(true);
    expect(isAddableContentSectionType("IMAGES")).toBe(true);
    expect(isAddableContentSectionType("TITLE")).toBe(false);
    expect(isAddableContentSectionType("TEXT_FIELDS")).toBe(false);
    expect(isAddableContentSectionType("NOPE")).toBe(false);
    expect(isAddableContentSectionType(undefined)).toBe(false);
  });
});
