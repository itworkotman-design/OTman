import { describe, expect, it } from "vitest";
import { canGoBack, canGoForward, initialArchiveHistory, visitArchivePath } from "./history";

describe("archive explorer history", () => {
  it("starts with the first visited path and nothing to go back/forward to", () => {
    const state = visitArchivePath(initialArchiveHistory, "/dashboard/archive", false);
    expect(state.entries).toEqual(["/dashboard/archive"]);
    expect(canGoBack(state)).toBe(false);
    expect(canGoForward(state)).toBe(false);
  });

  it("pushes link navigations and allows going back", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    expect(state.entries).toEqual(["/a", "/b"]);
    expect(state.index).toBe(1);
    expect(canGoBack(state)).toBe(true);
    expect(canGoForward(state)).toBe(false);
  });

  it("treats a popstate landing on the previous entry as Back, keeping forward history", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    state = visitArchivePath(state, "/a", true);
    expect(state.entries).toEqual(["/a", "/b"]);
    expect(state.index).toBe(0);
    expect(canGoForward(state)).toBe(true);
  });

  it("treats a popstate landing on the next entry as Forward", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    state = visitArchivePath(state, "/a", true);
    state = visitArchivePath(state, "/b", true);
    expect(state.index).toBe(1);
    expect(canGoForward(state)).toBe(false);
  });

  it("a link click to the previous path is a new entry, not Back (A -> B -> A)", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    state = visitArchivePath(state, "/a", false);
    expect(state.entries).toEqual(["/a", "/b", "/a"]);
    expect(state.index).toBe(2);
  });

  it("a new link navigation after going back drops the forward history", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    state = visitArchivePath(state, "/a", true);
    state = visitArchivePath(state, "/c", false);
    expect(state.entries).toEqual(["/a", "/c"]);
    expect(canGoForward(state)).toBe(false);
  });

  it("revisiting the current path is a no-op", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    const same = visitArchivePath(state, "/a", false);
    expect(same).toBe(state);
    state = visitArchivePath(state, "/a", true);
    expect(state.entries).toEqual(["/a"]);
  });

  it("a popstate to a path that isn't a neighbour (e.g. outside-archive history) resets to a new entry", () => {
    let state = visitArchivePath(initialArchiveHistory, "/a", false);
    state = visitArchivePath(state, "/b", false);
    state = visitArchivePath(state, "/z", true);
    expect(state.entries).toEqual(["/a", "/b", "/z"]);
    expect(state.index).toBe(2);
  });
});
