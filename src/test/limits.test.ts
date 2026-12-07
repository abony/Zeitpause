import { describe, expect, it } from "vitest";
import { checkMedia, checkSession, formatSessionMegabytes, MB, pdfNeedsWarning } from "@/lib/limits";

describe("media size limits", () => {
  it("allows a photo of exactly 2 MB", () => {
    expect(checkMedia("picture", 2 * MB, "image/png").ok).toBe(true);
  });
  it("rejects a photo over 2 MB", () => {
    expect(checkMedia("picture", 2 * MB + 1, "image/jpeg").ok).toBe(false);
  });
  it("allows a video of exactly 20 MB", () => {
    expect(checkMedia("video", 20 * MB, "video/mp4").ok).toBe(true);
  });
  it("rejects a video over 20 MB", () => {
    expect(checkMedia("video", 20 * MB + 1, "video/mp4").ok).toBe(false);
  });
  it("rejects a file whose type does not match", () => {
    expect(checkMedia("picture", 1000, "video/mp4").ok).toBe(false);
  });
  it("allows a 40 MB PDF (warning only, not blocked)", () => {
    expect(checkMedia("pdf", 40 * MB, "application/pdf").ok).toBe(true);
    expect(pdfNeedsWarning("pdf", 40 * MB)).toBe(true);
  });
  it("does not warn for a PDF of exactly 5 MB", () => {
    expect(pdfNeedsWarning("pdf", 5 * MB)).toBe(false);
  });
  it("rejects a non-PDF file in the PDF slot", () => {
    expect(checkMedia("pdf", 1000, "image/png").ok).toBe(false);
  });
  it("allows a session of exactly 100 MB", () => {
    expect(checkSession(100 * MB).ok).toBe(true);
  });
  it("blocks a session over 100 MB and reports the MB selected", () => {
    const r = checkSession(100 * MB + 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("100.000001 MB");
  });
  it("formats session totals with byte-level precision", () => {
    expect(formatSessionMegabytes(50 * MB + 512)).toBe("50.000488 MB");
  });
  it("blocks a PDF over 100 MB", () => {
    expect(checkMedia("pdf", 101 * MB, "application/pdf").ok).toBe(false);
  });
});
