// How each section shows on the item page for admins (always editable —
// there's no separate edit mode to switch on):
//   "readonly" — saved and never opened: exactly as on the item page (its
//                editor isn't even mounted, so it has nothing to save).
//   "editor"   — opened with its pencil (or just added).
//   "preview"  — opened before and closed again (or a new section that isn't
//                open): its editor stays mounted, so staged edits survive,
//                but it draws the item-page look from that staged content.
// `touched` = every section whose editor is mounted; it only grows until
// a finished Save (closeAllAfterSave) or Cancel, since unmounting an editor
// would drop what it has staged.
export type SectionEditState = { open: ReadonlySet<string>; touched: ReadonlySet<string> };
export type SectionDisplayMode = "readonly" | "preview" | "editor";

export const EMPTY_SECTION_EDIT_STATE: SectionEditState = { open: new Set(), touched: new Set() };

export function sectionDisplayMode(section: { key: string; id: string | null }, state: SectionEditState): SectionDisplayMode {
  if (state.open.has(section.key)) return "editor";
  if (section.id === null || state.touched.has(section.key)) return "preview";
  return "readonly";
}

export function openSection(state: SectionEditState, key: string): SectionEditState {
  return { open: new Set(state.open).add(key), touched: new Set(state.touched).add(key) };
}

export function closeSection(state: SectionEditState, key: string): SectionEditState {
  const open = new Set(state.open);
  open.delete(key);
  return { open, touched: state.touched };
}

// Adding a section opens just that one; every other open section closes
// (into its preview — nothing staged is lost).
export function openNewSection(state: SectionEditState, key: string): SectionEditState {
  return { open: new Set([key]), touched: new Set(state.touched).add(key) };
}

// After a save has fully landed nothing is staged any more, so every section
// goes back to its plain item-page look (its editor unmounts; the read-only
// view loads the saved content).
export function closeAllAfterSave(): SectionEditState {
  return EMPTY_SECTION_EDIT_STATE;
}
