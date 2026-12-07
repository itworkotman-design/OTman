import { beforeEach, describe, expect, it, vi } from "vitest";

const upsert = vi.fn();
vi.mock("@/lib/db", () => ({ prisma: { archiveItemText: { upsert: (...args: unknown[]) => upsert(...args) } } }));

import { MAX_TEXT_LENGTH, updateText } from "./texts";

describe("updateText", () => {
  beforeEach(() => upsert.mockReset());

  it("saves blank lines, line breaks and repeated spaces exactly as typed", async () => {
    const html = "<p>Heading</p><p></p><p></p><p>  two   spaces<br>next line</p>";
    const result = await updateText("c1", "t1", "i1", "s1", html);

    expect(result).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith({
      where: { sectionId: "s1" },
      create: { companyId: "c1", tenantId: "t1", itemId: "i1", sectionId: "s1", text: html },
      update: { text: html },
    });
  });

  it("keeps font size, color and alignment formatting", async () => {
    const html =
      '<p style="text-align: center"><span style="color: #273097; font-size: 28px"><strong>Big title</strong></span></p>';
    await updateText("c1", "t1", "i1", "s1", html);
    expect(upsert.mock.calls[0][0].update.text).toBe(html);
  });

  it("strips unsafe markup", async () => {
    await updateText("c1", "t1", "i1", "s1", '<p onclick="x()">hi</p><script>alert(1)</script>');
    expect(upsert.mock.calls[0][0].update.text).toBe("<p>hi</p>");
  });

  it("rejects non-text and over-long input without saving", async () => {
    expect(await updateText("c1", "t1", "i1", "s1", 42)).toEqual({ ok: false, reason: "INVALID_DATA" });
    expect(await updateText("c1", "t1", "i1", "s1", "x".repeat(MAX_TEXT_LENGTH + 1))).toEqual({
      ok: false,
      reason: "INVALID_DATA",
    });
    expect(upsert).not.toHaveBeenCalled();
  });
});
