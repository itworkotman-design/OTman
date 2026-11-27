import { describe, expect, it } from "vitest";
import { fitCrumbs } from "./fitCrumbs";

// widths[0] is the root crumb with its "Archive" label; the compact
// (icon-only) root is 30px, the ellipsis button 24px.
const fit = (widths: number[], available: number) => fitCrumbs(widths, 30, available, 24);

describe("fitCrumbs", () => {
  it("shows everything when every crumb fits", () => {
    expect(fit([90, 100, 100], 290)).toEqual({ compactRoot: false, hidden: 0 });
  });

  it("first shrinks the root to its icon (the label goes first)", () => {
    // 30 + 100 + 100 = 230 fits 250; the full row (290) doesn't.
    expect(fit([90, 100, 100], 250)).toEqual({ compactRoot: true, hidden: 0 });
  });

  it("then hides the crumbs after the root, keeping the icon and the deepest ones", () => {
    // 30 + 24 (…) + 100 + 100 = 254 fits 260.
    expect(fit([90, 100, 100, 100], 260)).toEqual({ compactRoot: true, hidden: 1 });
  });

  it("counts the ellipsis' own width when deciding", () => {
    // 30 + 100 + 100 = 230 would fit 240, but with the ellipsis 254 doesn't.
    expect(fit([90, 100, 100, 100], 240)).toEqual({ compactRoot: true, hidden: 2 });
  });

  it("always keeps the last crumb, even when it alone doesn't fit (it truncates)", () => {
    expect(fit([90, 100, 100, 500], 200)).toEqual({ compactRoot: true, hidden: 2 });
  });

  it("with only the root, never shrinks it", () => {
    expect(fit([90], 50)).toEqual({ compactRoot: false, hidden: 0 });
  });
});
