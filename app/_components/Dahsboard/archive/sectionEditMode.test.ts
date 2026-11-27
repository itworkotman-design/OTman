import { describe, expect, it } from "vitest";
import { EMPTY_SECTION_EDIT_STATE, closeSection, openNewSection, openSection, sectionDisplayMode } from "./sectionEditMode";

const saved = { key: "a", id: "a" };
const pending = { key: "pending-1", id: null };

describe("sectionDisplayMode", () => {
  it("shows a saved, never-opened section as it looks on the item page", () => {
    expect(sectionDisplayMode(saved, EMPTY_SECTION_EDIT_STATE)).toBe("readonly");
  });

  it("shows the editor once the section's pencil was tapped", () => {
    expect(sectionDisplayMode(saved, openSection(EMPTY_SECTION_EDIT_STATE, "a"))).toBe("editor");
  });

  it("closing an opened section previews its staged (unsaved) content", () => {
    const state = closeSection(openSection(EMPTY_SECTION_EDIT_STATE, "a"), "a");
    expect(sectionDisplayMode(saved, state)).toBe("preview");
  });

  it("a closed new section previews too — it has no saved version to show", () => {
    expect(sectionDisplayMode(pending, EMPTY_SECTION_EDIT_STATE)).toBe("preview");
  });
});

describe("openNewSection", () => {
  it("opens only the new section and closes the others, keeping their staged state", () => {
    let state = openSection(EMPTY_SECTION_EDIT_STATE, "a");
    state = openNewSection(state, "pending-1");
    expect(sectionDisplayMode(pending, state)).toBe("editor");
    expect(sectionDisplayMode(saved, state)).toBe("preview");
  });
});
