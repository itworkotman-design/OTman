import { describe, expect, it } from "vitest";
import { buildConversationPreview } from "./conversationPreview";

describe("buildConversationPreview", () => {
  it("strips the thread token marker and collapses whitespace", () => {
    expect(
      buildConversationPreview({
        bodyText: "Hi,\n\n  can you come   earlier?\n[OTMAN:abc123]",
        bodyHtml: null,
      }),
    ).toBe("Hi, can you come earlier?");
  });

  it("drops the quoted earlier conversation (English and Norwegian reply headers, > lines)", () => {
    expect(
      buildConversationPreview({
        bodyText: "Yes, Tuesday works.\n\nOn Mon, 1 Dec 2026 at 10:00, OTman <post@otman.no> wrote:\n> When suits you?",
        bodyHtml: null,
      }),
    ).toBe("Yes, Tuesday works.");

    expect(
      buildConversationPreview({
        bodyText: "Takk!\n\nDen man. 1. des. 2026 kl. 10:00 skrev OTman <post@otman.no>:\n> Hei",
        bodyHtml: null,
      }),
    ).toBe("Takk!");

    expect(buildConversationPreview({ bodyText: "Ok\n> older text", bodyHtml: null })).toBe("Ok");
  });

  it("falls back to the HTML body as plain text", () => {
    expect(
      buildConversationPreview({ bodyText: null, bodyHtml: "<p>Hello <b>there</b></p><p>Second&nbsp;line</p>" }),
    ).toBe("Hello there Second line");
  });

  it("keeps the whole text when the reply starts with a quote (nothing else to show)", () => {
    expect(buildConversationPreview({ bodyText: "> only quoted", bodyHtml: null })).toBe("only quoted");
  });

  it("truncates long messages with an ellipsis", () => {
    const preview = buildConversationPreview({ bodyText: "a".repeat(500), bodyHtml: null }, 20);
    expect(preview).toBe(`${"a".repeat(19)}…`);
  });

  it("returns an empty string when there is no body", () => {
    expect(buildConversationPreview({ bodyText: null, bodyHtml: null })).toBe("");
  });
});
