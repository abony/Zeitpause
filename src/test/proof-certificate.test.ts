import { describe, expect, it } from "vitest";
import type { FeedItem } from "@/lib/vault.functions";
import { buildProofCertificateHtml } from "@/lib/proof-certificate";

const item: FeedItem = {
  id: "cap-123",
  isMine: true,
  isIncoming: false,
  sender: { handle: "alice", displayName: "Alice", avatarUrl: null },
  mediaType: "picture",
  visibility: "public",
  revealAt: null,
  recipientHandle: null,
  caption: "",
  fileSize: 1536,
  mimeType: "image/png",
  sha256: "a".repeat(64),
  safetyStatus: null,
  safetyReason: null,
  uploadStartedAt: "2026-12-08T11:20:15.123456+00:00",
  uploadCompletedAt: "2026-12-08T11:20:16.000Z",
  deletedAt: null,
  privateLocked: false,
  timeLocked: false,
};

describe("proof certificate HTML", () => {
  it("includes the exact record metadata, hash, and QR link", () => {
    const html = buildProofCertificateHtml(
      item,
      "https://example.test/vault?q=cap-123",
      "data:image/png;base64,AA==",
    );

    expect(html).toContain("<h1>zeitpause</h1>");
    expect(html).toContain("Record ID</dt>");
    expect(html).toContain("cap-123</dd>");
    expect(html).toContain("@alice</dd>");
    expect(html).toContain("picture</dd>");
    expect(html).toContain("1.5 KB (1,536 bytes)</dd>");
    expect(html).toContain("2026-12-08T11:20:15.123456+00:00</dd>");
    expect(html).toContain("a".repeat(64));
    expect(html).toContain('src="data:image/png;base64,AA=="');
    expect(html).toContain('href="https://example.test/vault?q=cap-123"');
    expect(html).toContain("Unofficial evidence copy");
    expect(html).toContain("window.print()");
  });

  it("escapes untrusted metadata before embedding it in HTML", () => {
    const html = buildProofCertificateHtml(
      {
        ...item,
        id: '<img src=x onerror="alert(1)">',
        sender: { ...item.sender, handle: "alice&bob" },
      },
      "https://example.test/vault",
      "data:image/png;base64,AA==",
    );

    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(html).toContain("@alice&amp;bob");
    expect(html).not.toContain('<img src=x onerror="alert(1)">');
  });
});
