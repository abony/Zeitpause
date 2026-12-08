import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FeedItem } from "@/lib/vault.functions";
import { CapsuleCard } from "@/components/vault/CapsuleCard";

const pdfItem: FeedItem = {
  id: "capsule-1",
  isMine: true,
  isIncoming: false,
  sender: { handle: "sender", displayName: "Sender", avatarUrl: null },
  mediaType: "pdf",
  visibility: "public",
  revealAt: null,
  recipientHandle: null,
  caption: "A private document",
  fileSize: 1024,
  mimeType: "application/pdf",
  sha256: "a".repeat(64),
  safetyStatus: null,
  safetyReason: null,
  uploadStartedAt: "2025-01-01T00:00:00.000Z",
  uploadCompletedAt: "2025-01-01T00:00:01.000Z",
  deletedAt: null,
  privateLocked: false,
  timeLocked: false,
};

describe("CapsuleCard PDF consent gate", () => {
  it("keeps the PDF hidden until the reveal action supplies its URL", () => {
    const onReveal = vi.fn();
    const { rerender } = render(
      <CapsuleCard
        item={pdfItem}
        highlight={false}
        mediaUrl={null}
        revealing={false}
        onReveal={onReveal}
        onDecline={vi.fn()}
        onBlock={vi.fn()}
        onDelete={vi.fn()}
        onInspect={vi.fn()}
        onCopyHash={vi.fn()}
      />,
    );

    expect(screen.queryByTitle("PDF viewer for capsule capsule-1")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open PDF in New Tab" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve & Reveal Media" }));
    expect(onReveal).toHaveBeenCalledOnce();

    rerender(
      <CapsuleCard
        item={pdfItem}
        highlight={false}
        mediaUrl="https://media.example/capsule.pdf"
        revealing={false}
        onReveal={onReveal}
        onDecline={vi.fn()}
        onBlock={vi.fn()}
        onDelete={vi.fn()}
        onInspect={vi.fn()}
        onCopyHash={vi.fn()}
      />,
    );

    expect(screen.getByTitle("PDF viewer for capsule capsule-1")).toHaveAttribute("src", "https://media.example/capsule.pdf");
    expect(screen.getByRole("link", { name: "Open PDF in New Tab" })).toHaveAttribute("href", "https://media.example/capsule.pdf");
    expect(screen.getByRole("link", { name: "Open PDF in New Tab" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "Open PDF in New Tab" })).toHaveAttribute("target", "_blank");
  });
});
