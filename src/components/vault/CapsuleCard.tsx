import { useEffect, useState } from "react";
import type { FeedItem } from "@/lib/vault.functions";
import { formatBytes, formatLocal, formatUtc } from "@/lib/limits";
import { initials } from "@/lib/profile";

const badge = "px-2 py-0.5 rounded text-[10px] font-mono font-semibold border";

function Countdown({ target }: { target: string }) {
  const [left, setLeft] = useState(() => new Date(target).getTime() - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(new Date(target).getTime() - Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (left <= 0) return <span>Ready — refresh to open</span>;
  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return <span className="tabular-nums">{d > 0 ? `${d}d ` : ""}{String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(sec).padStart(2, "0")}</span>;
}

export function CapsuleCard(props: {
  item: FeedItem;
  highlight: boolean;
  mediaUrl: string | null;
  revealing: boolean;
  onReveal: () => void;
  onDecline: () => void;
  onBlock: () => void;
  onDelete: () => void;
  onInspect: () => void;
  onDownloadCertificate: () => void;
  onCopyHash: () => void;
}) {
  const { item: r } = props;

  if (r.deletedAt) {
    return (
      <article className="bg-page rounded-2xl border border-line p-5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className={`${badge} bg-warn-bg text-warn-ink border-warn-line`}>AUDIT TOMBSTONE</span>
          <span className="font-mono text-ink-3">{r.id}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-dashed border-line font-mono text-xs text-ink-3">
          [Media removed on {formatUtc(r.deletedAt)} — Original Start Time ({formatUtc(r.uploadStartedAt)}) &amp; SHA-256 preserved]
        </div>
        <div className="flex items-center justify-between text-xs font-mono text-ink-3">
          <span>SHA-256: {r.sha256.slice(0, 18)}…</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={props.onInspect}
              className="text-brand hover:underline font-sans font-semibold"
            >
              Inspect Certificate
            </button>
            <button
              type="button"
              onClick={props.onDownloadCertificate}
              className="text-brand hover:underline font-sans font-semibold"
            >
              Download Proof Certificate
            </button>
          </div>
        </div>
      </article>
    );
  }

  const isNsfw = r.safetyStatus === "nsfw";
  let visBadge = <span className={`${badge} bg-brand-soft text-brand border-brand-line`}>PUBLIC</span>;
  if (r.visibility === "private") {
    visBadge = r.privateLocked
      ? <span className={`${badge} bg-warn-bg text-warn-ink border-warn-line`}>PRIVATE • LOCKED</span>
      : <span className={`${badge} bg-brand-soft text-brand border-brand-line`}>PRIVATE • UNLOCKED</span>;
  } else if (r.visibility === "scheduled") {
    visBadge = <span className={`${badge} bg-info-bg text-info-ink border-info-line`}>{r.timeLocked ? "TIME-CAPSULE LOCKED" : "TIME-CAPSULE READY"}</span>;
  }

  let media;
  if (r.privateLocked) {
    media = (
      <div className="p-6 rounded-xl bg-page border border-warn-line text-warn-ink text-center space-y-2">
        <div className="text-xs font-mono font-bold">PRIVATE VAULT ENVELOPE LOCKED</div>
        <p className="text-xs text-ink-3">Enter the owner's access code above to unlock this capsule.</p>
      </div>
    );
  } else if (r.timeLocked && !r.isMine && r.revealAt) {
    media = (
      <div className="p-6 rounded-xl bg-page border border-info-line text-center space-y-2">
        <div className="text-xs font-mono font-bold text-info-ink">SCHEDULED TIME-CAPSULE SEALED</div>
        <div className="font-mono text-lg font-bold text-ink"><Countdown target={r.revealAt} /></div>
        <p className="text-[11px] text-ink-3">Unlocks at {formatUtc(r.revealAt)} (Local: {formatLocal(r.revealAt)})</p>
      </div>
    );
  } else if (!props.mediaUrl) {
    media = (
      <div className={`p-5 rounded-xl bg-page border ${isNsfw ? "border-danger-line" : "border-line"} space-y-3`}>
        {isNsfw && (
          <div className="p-3 rounded-lg bg-danger-bg text-danger-ink border border-danger-line text-xs space-y-1">
            <div className="font-bold">NSFW / VIOLENCE — AI Safety Warning</div>
            <p className="text-[11px] opacity-90">{r.safetyReason ?? "Flagged by automated AI moderation."}</p>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-ink">Media Hidden (Consent-First Gate)</div>
            <div className="text-[11px] text-ink-3">Read the note above before deciding to reveal this {r.mediaType}.</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={props.revealing} onClick={props.onReveal} className="px-3.5 py-2 rounded-lg bg-brand text-brand-ink hover:bg-brand-hover font-bold text-xs disabled:opacity-60">
              {props.revealing ? "Opening…" : "Approve & Reveal Media"}
            </button>
            {!r.isMine && (
              <button type="button" onClick={props.onDecline} className="px-3 py-2 rounded-lg bg-panel border border-line text-ink-2 font-semibold text-xs">Decline Capsule</button>
            )}
          </div>
        </div>
      </div>
    );
  } else if (r.mediaType === "voice") {
    media = <div className="p-3.5 rounded-xl bg-page border border-line"><audio controls src={props.mediaUrl} className="w-full h-10" /></div>;
  } else if (r.mediaType === "picture") {
    media = <div className="rounded-xl overflow-hidden border border-line bg-black"><img src={props.mediaUrl} alt={`Sealed capsule ${r.id}`} className="w-full max-h-80 object-contain mx-auto" /></div>;
  } else if (r.mediaType === "pdf") {
    media = (
      <div className="space-y-3">
        <iframe
          src={props.mediaUrl}
          title={`PDF viewer for capsule ${r.id}`}
          className="w-full h-[min(70vh,48rem)] rounded-xl border border-line bg-white"
        />
        <a
          href={props.mediaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex px-3.5 py-2 rounded-lg bg-brand text-brand-ink hover:bg-brand-hover font-bold text-xs"
        >
          Open PDF in New Tab
        </a>
      </div>
    );
  } else {
    media = <div className="rounded-xl overflow-hidden border border-line bg-black"><video controls src={props.mediaUrl} className="w-full max-h-80 mx-auto" /></div>;
  }

  return (
    <article className={`bg-surface rounded-2xl border border-line overflow-hidden shadow-vault ${props.highlight ? "sealed-highlight" : ""}`}>
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-full bg-panel border border-line flex items-center justify-center text-[10px] font-bold text-ink-2">{initials(r.sender.displayName)}</span>
            <span className="text-xs font-mono font-semibold text-ink">@{r.sender.handle}</span>
            {visBadge}
            {r.isIncoming && <span className={`${badge} bg-info-bg text-info-ink border-info-line`}>INCOMING</span>}
            {r.recipientHandle && r.isMine && <span className="text-[10px] font-mono text-ink-3">→ @{r.recipientHandle}</span>}
            {isNsfw && <span className={`${badge} bg-danger-bg text-danger-ink border-danger-line font-bold`}>NSFW / VIOLENCE</span>}
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono text-ink-3">{r.id}</span>
            {r.isMine
              ? <button type="button" onClick={props.onDelete} className="text-ink-3 hover:text-danger-ink">Delete</button>
              : <button type="button" onClick={props.onBlock} className="text-danger-ink hover:underline font-semibold">Block Sender</button>}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-panel border border-line">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-3 mb-1">Visible Note from Sender</div>
          <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap break-words">{r.caption}</p>
        </div>
        {media}
        <div className="rounded-xl bg-page border border-line p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <div>
            <div className="text-[10px] text-brand font-semibold uppercase">Upload Started (Server-Locked UTC)</div>
            <div className="text-ink font-bold mt-0.5">{formatUtc(r.uploadStartedAt)}</div>
            <div className="text-[11px] text-ink-3 mt-0.5">Your Local: {formatLocal(r.uploadStartedAt)}</div>
          </div>
          <div className="sm:border-l border-line sm:pl-3.5">
            <div className="text-[10px] text-ink-3 font-semibold uppercase">Sealed &amp; Verified</div>
            <div className="text-ink-2 font-semibold mt-0.5">{formatUtc(r.uploadCompletedAt)}</div>
            <div className="text-[11px] text-ink-3 mt-0.5">SHA-256: {r.sha256.slice(0, 14)}… • {formatBytes(r.fileSize)}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={props.onCopyHash} className="text-xs font-mono text-ink-3 hover:underline">Copy SHA-256 Hash</button>
            <button
              type="button"
              onClick={props.onInspect}
              className="text-xs font-semibold text-brand hover:underline"
            >
              Inspect Proof Certificate
            </button>
          </div>
          <button
            type="button"
            onClick={props.onDownloadCertificate}
            className="px-3 py-1.5 rounded-lg bg-brand-soft text-brand border border-brand-line text-xs font-semibold"
          >
            Download Proof Certificate
          </button>
        </div>
      </div>
    </article>
  );
}
