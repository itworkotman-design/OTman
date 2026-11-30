import { describe, expect, it } from "vitest";
import { Fragment, Schema, Slice } from "@tiptap/pm/model";
import { stripLinkMarks } from "./stripPastedLinks";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
  },
  marks: {
    link: { attrs: { href: {} }, inclusive: false },
    bold: {},
  },
});

describe("stripLinkMarks", () => {
  it("removes link marks from pasted text but keeps the text and other marks", () => {
    const link = schema.marks.link.create({ href: "mailto:partner@otman.no" });
    const bold = schema.marks.bold.create();
    const paragraph = schema.nodes.paragraph.create(null, [
      schema.text("Mail: "),
      schema.text("partner@otman.no", [bold, link]),
    ]);
    const slice = new Slice(Fragment.from(paragraph), 1, 1);

    const result = stripLinkMarks(slice, schema.marks.link);

    expect(result.content.textBetween(0, result.content.size)).toBe("Mail: partner@otman.no");
    const marks: string[] = [];
    result.content.descendants((node) => {
      node.marks.forEach((m) => marks.push(m.type.name));
    });
    expect(marks).toEqual(["bold"]);
    expect(result.openStart).toBe(1);
    expect(result.openEnd).toBe(1);
  });
});
