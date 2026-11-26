import { describe, expect, it } from "vitest";
import { entityActionKeys, shortcutInPlaceMessage } from "./entityActions";

const base = {
  kind: "item" as const,
  canEdit: true,
  hasOnChanged: true,
  canPin: true,
  canCopy: true,
  isShortcut: false,
  hasStatus: true,
  hasCode: true,
};

describe("entityActionKeys", () => {
  it("admin on a real item gets the full set, in menu order", () => {
    expect(entityActionKeys(base)).toEqual(["pin", "rename", "archive", "move", "shortcut", "delete", "copy"]);
  });

  it("folders never offer Add shortcut", () => {
    expect(entityActionKeys({ ...base, kind: "folder" })).not.toContain("shortcut");
  });

  it("a viewer only gets the personal / harmless ones", () => {
    expect(entityActionKeys({ ...base, canEdit: false })).toEqual(["pin", "copy"]);
    expect(entityActionKeys({ ...base, canEdit: false, canCopy: false })).toEqual(["pin"]);
  });

  it("mutations need somewhere to report back (onChanged)", () => {
    expect(entityActionKeys({ ...base, hasOnChanged: false })).toEqual(["pin", "copy"]);
  });

  it("a shortcut row offers move, remove, go to source and copy link", () => {
    expect(entityActionKeys({ ...base, isShortcut: true })).toEqual(["move", "delete", "go-to-source", "copy"]);
  });

  it("a viewer can't move a shortcut", () => {
    expect(entityActionKeys({ ...base, isShortcut: true, canEdit: false })).toEqual(["go-to-source", "copy"]);
  });

  it("archive toggle only when a status is known", () => {
    expect(entityActionKeys({ ...base, hasStatus: false })).not.toContain("archive");
  });
});

describe("shortcutInPlaceMessage", () => {
  it("success tells you to drag it where you want it", () => {
    expect(shortcutInPlaceMessage({ ok: true }, "Report", "en")).toEqual({
      tone: "success",
      message: 'Shortcut to "Report" created – drag it where you want it',
    });
    expect(shortcutInPlaceMessage({ ok: true }, "Rapport", "nb").message).toBe("Snarvei til «Rapport» laget – dra den dit du vil ha den");
  });

  it("a duplicate gets its own message", () => {
    expect(shortcutInPlaceMessage({ ok: false, reason: "DUPLICATE" }, "Report", "en")).toEqual({
      tone: "error",
      message: "There's already a shortcut to this here.",
    });
  });

  it("anything else is a generic failure", () => {
    expect(shortcutInPlaceMessage({ ok: false }, "Report", "nb")).toEqual({ tone: "error", message: "Kunne ikke legge til snarvei." });
  });
});
