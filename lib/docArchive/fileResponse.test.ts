import { describe, expect, it } from "vitest";
import { fileResponseHeaders } from "./fileResponse";

describe("fileResponseHeaders", () => {
  it("serves a PDF inline by default and as an attachment when asked", () => {
    const inline = fileResponseHeaders({ mimeType: "application/pdf", fileName: "a.pdf", sizeBytes: 10 }, false);
    expect(inline["Content-Type"]).toBe("application/pdf");
    expect(inline["Content-Disposition"]).toMatch(/^inline;/);
    expect(inline["Content-Length"]).toBe("10");

    const download = fileResponseHeaders({ mimeType: "application/pdf", fileName: "a.pdf", sizeBytes: 10 }, true);
    expect(download["Content-Disposition"]).toMatch(/^attachment;/);
  });

  it.each(["text/html", "application/xhtml+xml", "image/svg+xml", "text/xml", "application/xml", "text/javascript"])(
    "never serves %s inline, since it could run script on this site",
    (mimeType) => {
      const headers = fileResponseHeaders({ mimeType, fileName: "x", sizeBytes: 1 }, false);
      expect(headers["Content-Disposition"]).toMatch(/^attachment;/);
    },
  );

  it("guesses a previewable type from the extension when the upload had none", () => {
    expect(fileResponseHeaders({ mimeType: "application/octet-stream", fileName: "Scan.PDF", sizeBytes: 1 }, false)["Content-Type"]).toBe(
      "application/pdf",
    );
    expect(fileResponseHeaders({ mimeType: "", fileName: "photo.jpg", sizeBytes: 1 }, false)["Content-Type"]).toBe("image/jpeg");
    expect(fileResponseHeaders({ mimeType: "", fileName: "noext", sizeBytes: 1 }, false)["Content-Type"]).toBe(
      "application/octet-stream",
    );
  });

  it("keeps non-ASCII file names intact via filename* and a safe ASCII fallback", () => {
    const headers = fileResponseHeaders({ mimeType: "application/pdf", fileName: "Årsrapport – 2026 \"x\".pdf", sizeBytes: 1 }, false);
    const disposition = headers["Content-Disposition"];
    expect(disposition).toContain(`filename*=UTF-8''${encodeURIComponent("Årsrapport – 2026 \"x\".pdf")}`);
    // Every header value must be plain ASCII, or the Response constructor throws.
    expect(/^[\x20-\x7e]*$/.test(disposition)).toBe(true);
    expect(disposition).toMatch(/filename="[^"]*\.pdf"/);
  });
});
