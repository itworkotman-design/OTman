import { describe, expect, it } from "vitest";
import { emptyNewSectionKeys } from "./emptySections";

const sections = [
  { key: "saved", id: "s1" },
  { key: "new-empty", id: null },
  { key: "new-typed", id: null },
  { key: "new-upload", id: null },
];

describe("emptyNewSectionKeys", () => {
  it("returns only new sections with no content and no staged uploads", () => {
    const hasContent = (key: string) => key === "new-typed";
    expect(emptyNewSectionKeys(sections, hasContent, new Set(["new-upload"]))).toEqual(["new-empty"]);
  });

  it("never returns a saved section, even an empty one", () => {
    expect(emptyNewSectionKeys([{ key: "saved", id: "s1" }], () => false, new Set())).toEqual([]);
  });
});
