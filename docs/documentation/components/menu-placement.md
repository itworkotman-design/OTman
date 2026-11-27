# menuPlacement.ts

**Path:** `app/_components/Dahsboard/archive/menuPlacement.ts` (tested in `menuPlacement.test.ts`)

Pure helper for dropdowns that are portalled to `<body>` with `position: fixed`, so that a scrolling (overflow) ancestor can't clip them. Used by `PillActions`'s mobile "⋯" menu, whose section list scrolls horizontally on phones.

## Functions

- `placeMenu(trigger, menu, viewport) → { top, left }`
  - Puts the menu 4px below the trigger, right-aligned to it.
  - Flips the menu above the trigger when it would run past the bottom of the screen.
  - If it fits on neither side, pins it to the bottom margin.
  - Always keeps it at least 8px inside the viewport.
