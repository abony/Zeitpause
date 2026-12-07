import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { FeedItem } from "@/lib/vault.functions";
import { formatBytes, formatLocal, formatUtc, sha256Hex } from "@/lib/limits";

export function CertificateDialog({ item, onClose }: { item: FeedItem | null; onClose: () => void }) {
  const [result, setResult] = useState<{ match: boolean; hash: string } | null>(null);

  async function verify(file: File | undefined) {
    if (!file || !item) return;
    const hash = await sha256Hex(await file.arrayBuffer());
    setResult({ match: hash === item.sha256, hash });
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
