import { describe, expect, it } from "vitest";
import { describeGrant, initialsFor } from "./sharingLevels";

const EDIT = ["view", "create", "upload", "edit", "delete", "restore", "move", "manage_metadata", "manage_status"] as const;

describe("describeGrant", () => {
  it("classifies a view-only grant", () => {
    expect(describeGrant(["view"])).toEqual({ base: "view", canManageSharing: false });
  });

  it("classifies a view grant with sharing rights", () => {
    expect(describeGrant(["view", "manage_permissions"])).toEqual({ base: "view", canManageSharing: true });
  });

  it("classifies the contributor bundle as edit, in any order", () => {
    expect(describeGrant([...EDIT].reverse())).toEqual({ base: "edit", canManageSharing: false });
  });

  it("classifies the full bundle as edit + manage sharing", () => {
    expect(describeGrant([...EDIT, "manage_permissions"])).toEqual({ base: "edit", canManageSharing: true });
  });

  it("falls back to custom for a non-standard set", () => {
    expect(describeGrant(["view", "upload"])).toEqual({ base: "custom", canManageSharing: false });
    expect(describeGrant(["manage_permissions"])).toEqual({ base: "custom", canManageSharing: true });
  });
});

describe("initialsFor", () => {
  it("takes the first letter of the first two words", () => {
    expect(initialsFor("Emma Larsen")).toBe("EL");
    expect(initialsFor("mia  hansen berg")).toBe("MH");
  });

  it("uses one letter for a single word", () => {
    expect(initialsFor("You")).toBe("Y");
  });

  it("uses the local part of an email", () => {
    expect(initialsFor("jon.berg@example.com")).toBe("JB");
    expect(initialsFor("jonberg@example.com")).toBe("J");
  });

  it("returns ? for an empty label", () => {
    expect(initialsFor("  ")).toBe("?");
  });
});
