import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { FeedItem } from "@/lib/vault.functions";
import { formatBytes, formatLocal, formatUtc, sha256Hex } from "@/lib/limits";

export function CertificateDialog({ item, onClose }: { item: FeedItem | null; onClose: () => void }) {
  const [result, setResult] = useState<{ match: boolean; hash: string } | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  async function verify(file: File | undefined) {
    if (!file || !item) return;
    const hash = await sha256Hex(await file.arrayBuffer());
    setResult({ match: hash === item.sha256, hash });
  }

  async function downloadPdfCertificate() {
    if (!item || generatingPdf) return;
    setGeneratingPdf(true);

    try {
      const [{ default: jsPDF }, { default: QRCode }] = await Promise.all([
        import("jspdf"),
        import("qrcode"),
      ]);
      const capsuleUrl = new URL("/vault", window.location.origin);
      capsuleUrl.searchParams.set("q", item.id);
      const qrDataUrl = await QRCode.toDataURL(capsuleUrl.toString(), {
        errorCorrectionLevel: "H",
        margin: 1,
        width: 280,
      });

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 18;
      const contentWidth = pageWidth - margin * 2;
      const lineHeight = 5;
      const footer = "This certificate verifies file integrity and the server timestamp at upload time. It is unofficial supporting evidence, not a notary or court-certified record.";
      const footerLines = pdf.splitTextToSize(footer, contentWidth);
      const footerHeight = footerLines.length * 4;
      const contentBottom = pageHeight - margin - footerHeight - 8;
      let y = margin;

      const ensureSpace = (height: number) => {
        if (y + height > contentBottom) {
          pdf.addPage();
          y = margin;
        }
      };

      const addField = (label: string, value: string, fontSize = 10) => {
        const lines = pdf.splitTextToSize(value || "—", contentWidth);
        ensureSpace(5 + lines.length * lineHeight + 4);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.setTextColor(91, 103, 113);
        pdf.text(label, margin, y);
        y += 5;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(fontSize);
        pdf.setTextColor(27, 38, 48);
        pdf.text(lines, margin, y);
        y += lines.length * lineHeight + 4;
      };

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(20);
      pdf.setTextColor(36, 122, 102);
      pdf.text("Zeitpause Timestamp Proof Certificate", margin, y + 7);
      y += 14;
      pdf.setDrawColor(36, 122, 102);
      pdf.setLineWidth(0.7);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 9;

      addField("Capsule ID", item.id);
      addField("Title", item.caption || "Untitled capsule");
      addField("Exact upload timestamp (UTC, ISO-8601)", item.uploadStartedAt);
      addField("Full SHA-256 file hash", item.sha256.match(/.{1,32}/g)?.join("\n") ?? item.sha256, 9);

      ensureSpace(48);
      const qrSize = 36;
      pdf.addImage(qrDataUrl, "PNG", margin, y, qrSize, qrSize);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.setTextColor(27, 38, 48);
      pdf.text("Verify this capsule", margin + qrSize + 6, y + 5);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(65, 77, 87);
      pdf.text(
        pdf.splitTextToSize(capsuleUrl.toString(), contentWidth - qrSize - 6),
        margin + qrSize + 6,
        y + 11,
      );

      pdf.setPage(pdf.getNumberOfPages());
      pdf.setDrawColor(217, 224, 230);
      pdf.setLineWidth(0.3);
      pdf.line(margin, pageHeight - margin - footerHeight - 4, pageWidth - margin, pageHeight - margin - footerHeight - 4);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(91, 103, 113);
      pdf.text(footerLines, margin, pageHeight - margin - footerHeight);

      const fileId = item.id.replace(/[^a-zA-Z0-9_-]/g, "-");
      pdf.save(`zeitpause-certificate-${fileId}.pdf`);
    } catch (error) {
      console.error("downloadPdfCertificate", error);
      toast.error("Could not create the PDF certificate.");
    } finally {
      setGeneratingPdf(false);
    }
  }

  const rows: Array<[string, string]> = item ? [
    ["Capsule ID", item.id],
    ["Sender", `@${item.sender.handle}`],
    ["Type", item.mediaType],
    ["Size", formatBytes(item.fileSize)],
    ["Upload started (server UTC)", formatUtc(item.uploadStartedAt)],
    ["Your local time", formatLocal(item.uploadStartedAt)],
    ["Sealed (UTC)", formatUtc(item.uploadCompletedAt)],
    ["AI safety", `${item.safetyStatus ?? "—"}${item.safetyReason ? ` — ${item.safetyReason}` : ""}`],
    ...(item.deletedAt ? [["Media removed (UTC)", formatUtc(item.deletedAt)] as [string, string]] : []),
  ] : [];

  return (
    <Dialog open={!!item} onOpenChange={(o) => { if (!o) { setResult(null); onClose(); } }}>
      <DialogContent className="max-w-lg bg-surface border-line">
        <DialogHeader><DialogTitle className="text-ink">Proof Certificate</DialogTitle></DialogHeader>
        {item && (
          <div className="space-y-4">
            <dl className="space-y-1.5 text-xs">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-2">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="font-mono text-ink break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="p-3 rounded-xl bg-page border border-line">
              <div className="text-[10px] font-mono uppercase text-brand font-semibold mb-1">SHA-256</div>
              <div className="font-mono text-[11px] text-ink break-all">{item.sha256}</div>
            </div>
            <button
              type="button"
              onClick={() => { void downloadPdfCertificate(); }}
              disabled={generatingPdf}
              className="w-full px-4 py-2.5 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-semibold text-xs disabled:opacity-60"
            >
              {generatingPdf ? "Generating PDF…" : "Download PDF Certificate"}
            </button>
            <label className="block p-4 rounded-xl border border-dashed border-line-strong text-center cursor-pointer hover:bg-page">
              <input type="file" className="sr-only" onChange={(e) => verify(e.target.files?.[0])} />
              <span className="text-xs text-ink-2">Choose a downloaded copy to verify its SHA-256</span>
            </label>
            {result && (
              <div className={`p-3 rounded-xl border text-xs ${result.match ? "bg-brand-soft text-brand border-brand-line" : "bg-danger-bg text-danger-ink border-danger-line"}`}>
                <div className="font-bold">{result.match ? "✓ Match — file is identical to the sealed original" : "✕ Mismatch — this file differs from the sealed original"}</div>
                <div className="font-mono text-[10px] break-all mt-1 opacity-80">{result.hash}</div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
