import { describe, expect, it } from "vitest";
import { fileKind } from "./fileKind";

describe("fileKind", () => {
  it("labels by extension, upper-cased", () => {
    expect(fileKind("Contract.pdf", "application/pdf")).toEqual({ label: "PDF", tone: "pdf" });
    expect(fileKind("notes.DOCX", "")).toEqual({ label: "DOCX", tone: "doc" });
    expect(fileKind("budget.xlsx", "")).toMatchObject({ label: "XLSX", tone: "sheet" });
    expect(fileKind("photo.jpeg", "image/jpeg")).toMatchObject({ label: "JPEG", tone: "image" });
    expect(fileKind("archive.zip", "")).toMatchObject({ label: "ZIP", tone: "archive" });
  });

  it("falls back to the mime type when there's no extension", () => {
    expect(fileKind("scan", "application/pdf")).toEqual({ label: "PDF", tone: "pdf" });
    expect(fileKind("picture", "image/png")).toMatchObject({ tone: "image" });
  });

  it("unknown files get a generic badge; long extensions are cut to 4 chars", () => {
    expect(fileKind("README", "")).toEqual({ label: "FILE", tone: "other" });
    expect(fileKind("data.parquet", "")).toEqual({ label: "PARQ", tone: "other" });
  });
});

describe("fileTypeName", () => {
  it("names common types in words", async () => {
    const { fileTypeName } = await import("./fileKind");
    expect(fileTypeName("a.pdf", "application/pdf", "en")).toBe("PDF document");
    expect(fileTypeName("a.pdf", "application/pdf", "nb")).toBe("PDF-dokument");
    expect(fileTypeName("report.docx", "", "en")).toBe("Word document");
    expect(fileTypeName("sheet.xlsx", "", "nb")).toBe("Excel-regneark");
    expect(fileTypeName("photo.png", "image/png", "en")).toBe("PNG image");
  });

  it("falls back to the extension, then the mime type", async () => {
    const { fileTypeName } = await import("./fileKind");
    expect(fileTypeName("a.foo", "application/x-foo", "en")).toBe("FOO file");
    expect(fileTypeName("scan", "application/pdf", "en")).toBe("PDF document");
    expect(fileTypeName("noext", "", "nb")).toBe("Fil");
  });
});

describe("fileRowMeta", () => {
  // Built from local time, so the expected "14:32" holds in any time zone.
  const uploadedAt = new Date(2026, 11, 7, 14, 32).toISOString();

  it("gives type, size and when/by whom it was uploaded", async () => {
    const { fileRowMeta } = await import("./fileKind");
    expect(
      fileRowMeta({ fileName: "a.xlsx", mimeType: "", sizeBytes: 211_251, uploadedAt, uploadedBy: "Kari" }, "en"),
    ).toEqual(["Excel spreadsheet", "206.3 KB", "Uploaded 07.12.26 14:32 by Kari"]);
    expect(
      fileRowMeta({ fileName: "a.xlsx", mimeType: "", sizeBytes: 211_251, uploadedAt, uploadedBy: "Kari" }, "nb"),
    ).toEqual(["Excel-regneark", "206.3 KB", "Lastet opp 07.12.26 14:32 av Kari"]);
  });

  it("leaves out what isn't known", async () => {
    const { fileRowMeta } = await import("./fileKind");
    expect(fileRowMeta({ fileName: "a.pdf", mimeType: "", sizeBytes: 10, uploadedAt, uploadedBy: null }, "en")).toEqual([
      "PDF document",
      "10 B",
      "Uploaded 07.12.26 14:32",
    ]);
    // A staged file that hasn't been uploaded yet.
    expect(fileRowMeta({ fileName: "a.pdf", mimeType: "", sizeBytes: 10 }, "en")).toEqual(["PDF document", "10 B"]);
    expect(fileRowMeta({ fileName: "a.pdf", mimeType: "", sizeBytes: 10, uploadedAt: "not a date" }, "en")).toEqual([
      "PDF document",
      "10 B",
    ]);
  });
});
