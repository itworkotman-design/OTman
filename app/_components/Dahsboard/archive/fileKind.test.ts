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
