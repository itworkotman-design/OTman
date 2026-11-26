import { describe, expect, it } from "vitest";
import { takePickedFiles } from "./takePickedFiles";

// Mimics <input type="file">: `files` is a LIVE list that the browser empties
// when `value` is reset to "" (which the pickers do so the same file can be
// picked again).
function fakeFileInput(names: string[]) {
  let list = names.map((name) => ({ name }) as unknown as File);
  return {
    get files() {
      return list as unknown as FileList;
    },
    set value(next: string) {
      if (next === "") list = [];
    },
  };
}

describe("takePickedFiles", () => {
  it("returns every picked file even though clearing the input empties its list", () => {
    const input = fakeFileInput(["a.jpg", "b.jpg"]);
    expect(takePickedFiles(input).map((file) => file.name)).toEqual(["a.jpg", "b.jpg"]);
    expect(input.files).toHaveLength(0);
  });

  it("returns nothing when nothing was picked", () => {
    expect(takePickedFiles({ files: null, value: "" })).toEqual([]);
  });
});
