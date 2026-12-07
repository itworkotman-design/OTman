// How much an archive search returns. The search box's live dropdown only
// needs a handful of hits per keystroke; pressing Enter opens the search
// results page (/dashboard/archive/search), which runs the same search with
// much larger caps so you can scroll through everything and pick there.
// Kept free of DB imports so the client can read the caps too (to say when
// a results page was cut off).

export type ArchiveSearchMode = "dropdown" | "page";

export type ArchiveSearchLimits = {
  // Per text query (folders, items) by name/description in searchArchiveTree.
  treeTextMatch: number;
  // Folders + items returned by searchArchiveTree in total.
  treeResults: number;
  // Rows fetched per content source (text fields, files, …) in searchArchiveContent.
  contentCandidates: number;
  // Content matches returned by searchArchiveContent in total.
  contentMatches: number;
};

const LIMITS: Record<ArchiveSearchMode, ArchiveSearchLimits> = {
  dropdown: { treeTextMatch: 20, treeResults: 30, contentCandidates: 25, contentMatches: 20 },
  page: { treeTextMatch: 200, treeResults: 300, contentCandidates: 200, contentMatches: 300 },
};

export function searchLimitsFor(mode: ArchiveSearchMode): ArchiveSearchLimits {
  return LIMITS[mode];
}

export function parseSearchMode(value: string | null | undefined): ArchiveSearchMode {
  return value === "page" ? "page" : "dropdown";
}
