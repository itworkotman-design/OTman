import { describe, expect, it } from "vitest";
import { placeMenu } from "./menuPlacement";

const viewport = { width: 400, height: 800 };
const trigger = { top: 100, bottom: 132, left: 340, right: 372 };

describe("placeMenu", () => {
  it("opens below the trigger, right-aligned, when there is room", () => {
    expect(placeMenu(trigger, { width: 192, height: 200 }, viewport)).toEqual({ top: 136, left: 180 });
  });

  it("flips above the trigger when it would overflow the bottom", () => {
    const low = { top: 700, bottom: 732, left: 340, right: 372 };
    expect(placeMenu(low, { width: 192, height: 200 }, viewport)).toEqual({ top: 496, left: 180 });
  });

  it("keeps an 8px margin from the left edge", () => {
    const leftTrigger = { top: 100, bottom: 132, left: 10, right: 42 };
    expect(placeMenu(leftTrigger, { width: 192, height: 100 }, viewport).left).toBe(8);
  });

  it("pins to the bottom margin when it fits neither below nor above", () => {
    const mid = { top: 300, bottom: 332, left: 340, right: 372 };
    expect(placeMenu(mid, { width: 192, height: 700 }, viewport).top).toBe(92);
  });

  it("never goes above the top margin for a menu taller than the screen", () => {
    const mid = { top: 300, bottom: 332, left: 340, right: 372 };
    expect(placeMenu(mid, { width: 192, height: 900 }, viewport).top).toBe(8);
  });
});
