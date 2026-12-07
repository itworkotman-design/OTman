import type { ArchiveContentSectionType } from "@prisma/client";

// Client-side shapes + helpers shared by the search box's live dropdown
// (ArchiveSearchBar) and the search results page (/dashboard/archive/search).
// Both read GET /api/archive/search-tree; the page just asks for larger caps
// (mode=page, see lib/docArchive/searchLimits.ts).

export const ARCHIVE_SEARCH_PAGE = "/dashboard/archive/search";

export type ArchiveSearchResult =
  | { type: "folder"; id: string; name: string; description: string | null; code: string }
  | { type: "item"; id: string; folderId: string; name: string; description: string | null; code: string };

export type ArchiveContentMatch = {
  itemId: string;
  itemName: string;
  itemCode: string;
  folderId: string;
} & (
  | { kind: "textField"; label: string; value: string }
  | { kind: "title"; text: string }
  | { kind: "text"; text: string }
  | { kind: "fileDescription"; fileName: string | null; description: string; isImage: boolean }
  | { kind: "fileName"; fileName: string; isImage: boolean }
  | { kind: "spreadsheetCell"; value: string; column: string; row: number }
);

// Results-page URL for a query typed in a search box (null = nothing typed).
// `scopeFolderId` keeps a folder-scoped search scoped on the page too.
export function archiveSearchHref(query: string, scopeFolderId: string | null): string | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const params = new URLSearchParams({ q: trimmed });
  if (scopeFolderId) params.set("scope", scopeFolderId);
  return `${ARCHIVE_SEARCH_PAGE}?${params.toString()}`;
}

const MATCH_SECTION_TYPE: Record<ArchiveContentMatch["kind"], ArchiveContentSectionType> = {
  textField: "TEXT_FIELDS",
  title: "TITLE",
  text: "TEXT",
  spreadsheetCell: "SPREADSHEET",
  fileDescription: "FILES",
  fileName: "FILES",
};

export function matchSectionType(match: ArchiveContentMatch): ArchiveContentSectionType {
  if (match.kind === "fileDescription" || match.kind === "fileName") {
    return match.isImage ? "IMAGES" : "FILES";
  }
  return MATCH_SECTION_TYPE[match.kind];
}

export function matchSnippet(match: ArchiveContentMatch, locale: string): string {
  switch (match.kind) {
    case "textField":
      return `${match.label}: ${match.value}`;
    case "title":
    case "text":
      return match.text;
    case "fileDescription":
      return match.description;
    case "fileName":
      return match.fileName;
    case "spreadsheetCell":
      return match.row === -1
        ? `${locale === "nb" ? "Kolonne" : "Column"}: ${match.value}`
        : `${match.column}${locale === "nb" ? ", rad" : ", row"} ${match.row}: ${match.value}`;
  }
}

export type HighlightPart = { text: string; match: boolean };

// Splits `text` around every case-insensitive occurrence of `query`, so the
// results page can bold what matched. Name matching on the server also
// ignores spaces/dashes/commas ("basefolder" finds "Base Folder"); those
// loose hits just come back unhighlighted.
export function highlightParts(text: string, query: string): HighlightPart[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];

  const parts: HighlightPart[] = [];
  const haystack = text.toLowerCase();
  let from = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + needle.length), match: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts.length ? parts : [{ text, match: false }];
}

export type ArchiveSearchItemGroup = {
  id: string;
  folderId: string;
  code: string;
  name: string;
  description: string | null;
  // Matched by its own name/description/code (not only by content).
  nameMatched: boolean;
  contentMatches: ArchiveContentMatch[];
};

export type GroupedArchiveSearch = {
  folders: Extract<ArchiveSearchResult, { type: "folder" }>[];
  // Name/code matches first (in server order), then items found only by
  // their content, in the order their first match came back.
  items: ArchiveSearchItemGroup[];
  total: number;
};

// One card per item on the results page: an item's content matches are
// listed under it instead of as separate rows, so an item that matches in
// five places doesn't take five rows of the page.
export function groupSearchResults(
  results: ArchiveSearchResult[],
  matches: ArchiveContentMatch[],
): GroupedArchiveSearch {
  const folders: GroupedArchiveSearch["folders"] = [];
  const items = new Map<string, ArchiveSearchItemGroup>();

  for (const result of results) {
    if (result.type === "folder") {
      folders.push(result);
    } else if (!items.has(result.id)) {
      items.set(result.id, {
        id: result.id,
        folderId: result.folderId,
        code: result.code,
        name: result.name,
        description: result.description,
        nameMatched: true,
        contentMatches: [],
      });
    }
  }

  for (const match of matches) {
    let group = items.get(match.itemId);
    if (!group) {
      group = {
        id: match.itemId,
        folderId: match.folderId,
        code: match.itemCode,
        name: match.itemName,
        description: null,
        nameMatched: false,
        contentMatches: [],
      };
      items.set(match.itemId, group);
    }
    group.contentMatches.push(match);
  }

  return { folders, items: [...items.values()], total: results.length + matches.length };
}
