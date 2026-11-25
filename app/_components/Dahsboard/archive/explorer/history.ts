// Explorer-style Back/Forward bookkeeping for the archive shell.
//
// The browser's own history can't be queried (there's no portable
// "canGoForward"), so the shell mirrors the archive part of it here and uses
// this to enable/disable its Back/Forward buttons — the buttons themselves
// still call router.back()/router.forward(), so the browser stays the source
// of truth for where you actually end up.
//
// `viaPop` says whether the navigation came from a popstate (browser
// back/forward, or our own buttons calling them) rather than a link/push.
// Only a popstate can move the cursor within the existing entries; a push
// always appends (dropping any forward entries), even when it happens to
// land on the previous path (A -> B -> click link to A is three entries,
// just like in the browser).
export type ArchiveHistoryState = {
  entries: string[];
  index: number;
};

export const initialArchiveHistory: ArchiveHistoryState = { entries: [], index: -1 };

export function visitArchivePath(state: ArchiveHistoryState, path: string, viaPop: boolean): ArchiveHistoryState {
  if (state.entries[state.index] === path) return state;

  if (viaPop) {
    if (state.index > 0 && state.entries[state.index - 1] === path) {
      return { entries: state.entries, index: state.index - 1 };
    }
    if (state.entries[state.index + 1] === path) {
      return { entries: state.entries, index: state.index + 1 };
    }
  }

  const entries = [...state.entries.slice(0, state.index + 1), path];
  return { entries, index: entries.length - 1 };
}

export function canGoBack(state: ArchiveHistoryState): boolean {
  return state.index > 0;
}

export function canGoForward(state: ArchiveHistoryState): boolean {
  return state.index >= 0 && state.index < state.entries.length - 1;
}
