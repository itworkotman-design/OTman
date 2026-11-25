import { describe, expect, it } from "vitest";
import { applyPinChange } from "./pins";

describe("applyPinChange", () => {
  const rows = [
    { id: "a", isPinned: false },
    { id: "b", isPinned: true },
  ];

  it("flips only the matching row", () => {
    expect(applyPinChange(rows, "a", true)).toEqual([
      { id: "a", isPinned: true },
      { id: "b", isPinned: true },
    ]);
  });

  it("returns the same array when nothing changes, so React skips the re-render", () => {
    expect(applyPinChange(rows, "zzz", true)).toBe(rows);
    expect(applyPinChange(rows, "b", true)).toBe(rows);
  });
});
