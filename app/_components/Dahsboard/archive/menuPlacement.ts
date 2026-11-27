// Where to put a fixed-position dropdown next to its trigger: below it and
// right-aligned to it, flipped above when it would run off the bottom of the
// screen, and kept MARGIN px inside the viewport. Used by menus rendered in a
// portal so a scrolling (overflow) ancestor can't clip them.
const GAP = 4;
const MARGIN = 8;

type Rect = { top: number; bottom: number; left: number; right: number };
type Size = { width: number; height: number };

export function placeMenu(trigger: Rect, menu: Size, viewport: Size): { top: number; left: number } {
  let top = trigger.bottom + GAP;
  if (top + menu.height > viewport.height - MARGIN) {
    const above = trigger.top - GAP - menu.height;
    top = above >= MARGIN ? above : Math.max(MARGIN, viewport.height - MARGIN - menu.height);
  }
  const left = Math.min(Math.max(MARGIN, trigger.right - menu.width), viewport.width - MARGIN - menu.width);
  return { top, left: Math.max(MARGIN, left) };
}
