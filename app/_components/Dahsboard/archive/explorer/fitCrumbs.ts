// Explorer-style address bar overflow, in this order:
//   1. the root crumb drops its "Archive" label (compactRoot) — the archive
//      icon itself always stays;
//   2. the crumbs right after the root collapse into one "…" button
//      (ellipsisWidth), from the start, until the rest fits.
// widths[0] is the full root crumb, rootCompactWidth its icon-only size.
// The last crumb is never hidden — if it alone is still too wide, it
// truncates instead.
export function fitCrumbs(
  widths: number[],
  rootCompactWidth: number,
  available: number,
  ellipsisWidth: number,
): { compactRoot: boolean; hidden: number } {
  const total = (from: number) => widths.slice(from).reduce((sum, width) => sum + width, 0);
  if (widths.length <= 1 || widths[0] + total(1) <= available) return { compactRoot: false, hidden: 0 };
  if (rootCompactWidth + total(1) <= available) return { compactRoot: true, hidden: 0 };
  const maxHidden = widths.length - 2;
  for (let hidden = 1; hidden <= maxHidden; hidden++) {
    if (rootCompactWidth + ellipsisWidth + total(1 + hidden) <= available) return { compactRoot: true, hidden };
  }
  return { compactRoot: true, hidden: maxHidden };
}
