import { describe, expect, it } from "vitest";
import { isTextSectionEmpty, showBlankLines, splitPastedTextLines } from "./textSectionHtml";

describe("showBlankLines", () => {
  it("gives an empty paragraph a line break so a blank line keeps its height", () => {
    expect(showBlankLines("<p>One</p><p></p><p>Two</p>")).toBe("<p>One</p><p><br></p><p>Two</p>");
  });

  it("keeps several blank lines in a row", () => {
    expect(showBlankLines("<p>A</p><p></p><p></p><p></p><p>B</p>")).toBe(
      "<p>A</p><p><br></p><p><br></p><p><br></p><p>B</p>",
    );
  });

  it("handles empty paragraphs that carry attributes, like alignment", () => {
    expect(showBlankLines('<p style="text-align: center"></p>')).toBe('<p style="text-align: center"><br></p>');
  });

  it("leaves paragraphs with text and soft line breaks untouched", () => {
    const html = "<p>Line one<br>Line two</p><p>  spaced   out  </p>";
    expect(showBlankLines(html)).toBe(html);
  });
});

describe("splitPastedTextLines", () => {
  it("turns every line into its own line, keeping blank lines", () => {
    expect(splitPastedTextLines("Title\n\nFirst paragraph\nsecond line\n\n\nEnd")).toEqual([
      "Title",
      "",
      "First paragraph",
      "second line",
      "",
      "",
      "End",
    ]);
  });

  it("understands Windows and old Mac line endings", () => {
    expect(splitPastedTextLines("a\r\n\r\nb\rc")).toEqual(["a", "", "b", "c"]);
  });

  it("keeps spaces inside and around a line exactly", () => {
    expect(splitPastedTextLines("  indented\nx   y  ")).toEqual(["  indented", "x   y  "]);
  });
});

describe("isTextSectionEmpty", () => {
  it("is empty for no text, only blank paragraphs, or only whitespace", () => {
    expect(isTextSectionEmpty("")).toBe(true);
    expect(isTextSectionEmpty("<p></p><p></p>")).toBe(true);
    expect(isTextSectionEmpty("<p>   </p><p><br></p>")).toBe(true);
  });

  it("is not empty once any text is typed", () => {
    expect(isTextSectionEmpty("<p></p><p>x</p>")).toBe(false);
  });
});
