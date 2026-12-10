// Pure "where am I" model for the archive's Explorer-style chrome (address
// bar, Up button, tree highlighting/auto-expansion). Views that already load
// their own folder path + names publish a precise location built here (see
// useArchiveLocation in ArchiveExplorerContext); anything else — settings
// pages, static pages, or a view that hasn't finished loading yet — gets a
// URL-derived fallbackLocation instead.

export const ARCHIVE_BASE = "/dashboard/archive";

// Cache key for the archive root's own listing (root folders), alongside
// real folder ids.
export const ROOT_FOLDER_KEY = "__root__";

export type ArchiveFolderPathEntry =
  | { hidden: false; folderId: string; name: string | null }
  | { hidden: true };

export type AddressCrumb = {
  key: string;
  label: string;
  // null = not clickable (a collapsed run of hidden ancestors).
  href: string | null;
  // Folder whose subfolders the crumb's ▸ dropdown lists; null = no dropdown.
  folderId: string | null;
};

export type ArchiveLocation = {
  // Address-bar crumbs after the fixed leading "Archive" crumb.
  crumbs: AddressCrumb[];
  upHref: string | null;
  // Folder the search box scopes to (the open folder, or an item's folder).
  folderId: string | null;
  // Dotted display code shown when the address bar is switched to text input.
  code: string | null;
  // Folder ids, root first, to auto-expand under the tree's "Archive" node.
  expandFolderIds: string[];
  // Muted text after the crumbs (e.g. "(in Parent)" for shared entries).
  hint?: string | null;
};

type Locale = string;

function t(locale: Locale, nb: string, en: string): string {
  return locale === "nb" ? nb : en;
}

function codeHref(segments: string[]): string {
  return segments.length === 0 ? ARCHIVE_BASE : `${ARCHIVE_BASE}/${segments.join("/")}`;
}

// Crumbs for a folder path (root -> folder), one per entry, collapsing a run
// of hidden ancestors into a single non-clickable "…". `codePath[i]` is the
// URL segment of `path[i]`.
function folderPathCrumbs(path: ArchiveFolderPathEntry[], codePath: string[]): AddressCrumb[] {
  const crumbs: AddressCrumb[] = [];
  path.forEach((entry, index) => {
    if (entry.hidden) {
      if (crumbs.at(-1)?.href !== null || crumbs.length === 0) {
        crumbs.push({ key: `hidden-${index}`, label: "…", href: null, folderId: null });
      }
      return;
    }
    crumbs.push({
      key: `folder-${entry.folderId}`,
      label: entry.name ?? "…",
      href: codeHref(codePath.slice(0, index + 1)),
      folderId: entry.folderId,
    });
  });
  return crumbs;
}

// Visible folder ids from the root down to the first hidden entry — the tree
// can only expand through folders it can actually list.
function visiblePrefixIds(path: ArchiveFolderPathEntry[]): string[] {
  const ids: string[] = [];
  for (const entry of path) {
    if (entry.hidden) break;
    ids.push(entry.folderId);
  }
  return ids;
}

// Href of the nearest visible entry strictly before `beforeIndex`, or the
// archive root if there is none.
function nearestVisibleAncestorHref(path: ArchiveFolderPathEntry[], codePath: string[], beforeIndex: number): string {
  for (let index = beforeIndex - 1; index >= 0; index -= 1) {
    if (!path[index].hidden) return codeHref(codePath.slice(0, index + 1));
  }
  return ARCHIVE_BASE;
}

export function buildCodeLocation({
  path,
  codePath,
  current,
}: {
  // Folder path from GET /api/archive/folders/:id/path — for a folder, ends
  // with the folder itself; for an item, ends with the item's folder.
  path: ArchiveFolderPathEntry[];
  // The entity's own code split on "." (an item's has one more segment).
  codePath: string[];
  current: { kind: "folder" | "item"; id: string; name: string };
}): ArchiveLocation {
  const code = codePath.join(".");

  if (current.kind === "folder") {
    const crumbs = folderPathCrumbs(path, codePath);
    const last = crumbs.at(-1);
    if (last && last.folderId === current.id) last.label = current.name;
    return {
      crumbs,
      upHref: nearestVisibleAncestorHref(path, codePath, path.length - 1),
      folderId: current.id,
      code,
      expandFolderIds: visiblePrefixIds(path),
    };
  }

  const crumbs = folderPathCrumbs(path, codePath);
  crumbs.push({ key: `item-${current.id}`, label: current.name, href: codeHref(codePath), folderId: null });
  const lastPathEntry = path.at(-1);
  return {
    crumbs,
    upHref: nearestVisibleAncestorHref(path, codePath, path.length),
    folderId: lastPathEntry && !lastPathEntry.hidden ? lastPathEntry.folderId : null,
    code,
    expandFolderIds: visiblePrefixIds(path),
  };
}

// Folders/items reached via "Shared with me" have no guaranteed ancestor
// access (see FolderView's ArchiveLinkMode comment), so their address is
// always "Shared with me › <name>", never the real code path.
export function buildSharedLocation({
  kind,
  id,
  name,
  locale,
  locatedInName,
  folderId,
}: {
  kind: "folder" | "item";
  id: string;
  name: string;
  locale: Locale;
  locatedInName?: string | null;
  // For an item: its folder (search scope). Ignored for a folder.
  folderId?: string | null;
}): ArchiveLocation {
  const sharedHref = `${ARCHIVE_BASE}/shared`;
  return {
    crumbs: [
      { key: "shared", label: t(locale, "Delt med meg", "Shared with me"), href: sharedHref, folderId: null },
      { key: `${kind}-${id}`, label: name, href: `${ARCHIVE_BASE}/shared/${kind}/${id}`, folderId: null },
    ],
    upHref: sharedHref,
    folderId: kind === "folder" ? id : (folderId ?? null),
    code: null,
    expandFolderIds: [],
    hint: locatedInName ? `(${t(locale, "i", "in")} ${locatedInName})` : null,
  };
}

// A shortcut is shown inside the folder it was pointed into (its target
// folder), not the source item's real folder — see ShortcutItemView.
export function buildShortcutLocation({
  shortcutId,
  name,
  targetFolderPath,
  targetFolderCode,
}: {
  shortcutId: string;
  name: string;
  targetFolderPath: ArchiveFolderPathEntry[];
  targetFolderCode: string | null;
}): ArchiveLocation {
  const codePath = targetFolderCode ? targetFolderCode.split(".") : [];
  const crumbs = folderPathCrumbs(targetFolderPath, codePath);
  crumbs.push({ key: `shortcut-${shortcutId}`, label: name, href: `${ARCHIVE_BASE}/shortcut/${shortcutId}`, folderId: null });
  const lastPathEntry = targetFolderPath.at(-1);
  return {
    crumbs,
    upHref: targetFolderPath.length > 0 ? nearestVisibleAncestorHref(targetFolderPath, codePath, targetFolderPath.length) : ARCHIVE_BASE,
    folderId: lastPathEntry && !lastPathEntry.hidden ? lastPathEntry.folderId : null,
    code: null,
    expandFolderIds: visiblePrefixIds(targetFolderPath),
  };
}

const STATIC_PAGES: Record<string, { nb: string; en: string }> = {
  people: { nb: "Personer", en: "People" },
  recoverable: { nb: "Gjenopprettbare", en: "Recoverable" },
  search: { nb: "Søk", en: "Search" },
  shared: { nb: "Delt med meg", en: "Shared with me" },
  "ui-lab": { nb: "UI-lab", en: "UI lab" },
  shortcut: { nb: "Snarvei", en: "Shortcut" },
};

function emptyLocation(): ArchiveLocation {
  return { crumbs: [], upHref: null, folderId: null, code: null, expandFolderIds: [] };
}

// URL-only location, used until (or instead of) a view publishing a precise
// one. `nameForCode` looks a dotted display code up among names the tree has
// already loaded, so crumbs usually show real names right away.
export function fallbackLocation(
  pathname: string,
  locale: Locale,
  nameForCode: (code: string) => string | null,
): ArchiveLocation {
  const rest = pathname.startsWith(ARCHIVE_BASE) ? pathname.slice(ARCHIVE_BASE.length) : "";
  const segments = rest.split("/").filter(Boolean).map(safeDecode);
  if (segments.length === 0) return emptyLocation();

  const staticPage = STATIC_PAGES[segments[0]];
  if (staticPage) {
    const location = emptyLocation();
    location.crumbs = [{ key: segments[0], label: t(locale, staticPage.nb, staticPage.en), href: `${ARCHIVE_BASE}/${segments[0]}`, folderId: null }];
    location.upHref = segments.length > 1 && segments[0] === "shared" ? `${ARCHIVE_BASE}/shared` : ARCHIVE_BASE;
    return location;
  }

  const isSettings = segments.at(-1) === "settings";
  const codePath = isSettings ? segments.slice(0, -1) : segments;

  const crumbs: AddressCrumb[] = codePath.map((_, index) => {
    const code = codePath.slice(0, index + 1).join(".");
    return { key: `code-${code}`, label: nameForCode(code) ?? code, href: codeHref(codePath.slice(0, index + 1)), folderId: null };
  });
  if (isSettings) {
    crumbs.push({ key: "settings", label: t(locale, "Innstillinger", "Settings"), href: `${codeHref(codePath)}/settings`, folderId: null });
  }

  return {
    crumbs,
    upHref: isSettings ? codeHref(codePath) : codeHref(codePath.slice(0, -1)),
    folderId: null,
    code: codePath.join("."),
    expandFolderIds: [],
  };
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const CODE_SEGMENT = /^[A-Za-z0-9-]+$/;

// Typed address-bar input -> archive href, or null if it isn't a valid code
// path. Accepts a dotted display code ("53.1F"), a slash path ("53/1F"), or
// a pasted archive URL/path. Only ever returns an in-app archive href, so a
// pasted link to another site can't turn into a navigation.
export function parseAddressInput(input: string): string | null {
  let value = input.trim();

  if (/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      return null;
    }
    if (!value.startsWith(ARCHIVE_BASE)) return null;
  }

  value = value.split(/[?#]/)[0];
  if (value.startsWith(ARCHIVE_BASE)) value = value.slice(ARCHIVE_BASE.length);

  const segments = value
    .split(/[./]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (!segments.every((segment) => CODE_SEGMENT.test(segment))) return null;
  return codeHref(segments);
}

// Tree node keys are the chain of folder ids under a root ("archive/f1/f2"),
// so the same folder can be expanded independently under different roots
// (e.g. Quick access vs. Archive), like Explorer's navigation pane.
export function treeExpansionKeys(rootKey: string, folderIds: string[]): string[] {
  const keys = [rootKey];
  let current = rootKey;
  for (const id of folderIds) {
    current = `${current}/${id}`;
    keys.push(current);
  }
  return keys;
}

export type ArchiveAddTarget = {
  // Folder the new entry goes in; null = the archive root.
  folderId: string | null;
  // Tree row to expand after a create, so the new entry shows in the tree.
  treeKey: string;
  // What can be added there: the root only takes folders.
  kinds: Array<"folder" | "item">;
};

// Where the toolbar's "+ New" button adds, based on where you are: the
// archive root takes a new folder; a folder (or an item, whose folder it
// uses) takes a new folder or item. Nothing under "Shared with me", and
// nothing on pages with no folder (search, recoverable, a page still
// loading its location).
export function addTargetFor(pathname: string, location: ArchiveLocation): ArchiveAddTarget | null {
  const path = pathname.replace(/\/+$/, "");
  if (path === ARCHIVE_BASE) {
    return { folderId: null, treeKey: "archive", kinds: ["folder"] };
  }
  if (path.startsWith(`${ARCHIVE_BASE}/shared`) || !location.folderId) {
    return null;
  }

  const expandIds = location.expandFolderIds;
  const treeKey =
    expandIds.at(-1) === location.folderId ? treeExpansionKeys("archive", expandIds).at(-1)! : "archive";
  return { folderId: location.folderId, treeKey, kinds: ["folder", "item"] };
}
