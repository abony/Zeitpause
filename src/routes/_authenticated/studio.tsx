import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { finalizeUpload, resolveNsfw, startUpload } from "@/lib/vault.functions";
import { checkMedia, checkSession, formatBytes, formatSessionMegabytes, formatUtc, pdfNeedsWarning, sha256Hex, type MediaType } from "@/lib/limits";
import { TermsDialog } from "@/components/vault/TermsDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/studio")({
  head: () => ({
    meta: [
      { title: "Upload & Seal Studio — ZeitPause" },
      { name: "description", content: "Seal photos, videos, voice notes or PDFs with a server-locked UTC timestamp." },
      { property: "og:title", content: "Upload & Seal Studio — ZeitPause" },
      { property: "og:description", content: "Seal photos, videos, voice notes or PDFs with a server-locked UTC timestamp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StudioPage,
});

type Stage = { text: string; tone: "idle" | "active" | "done" | "warn" | "fail" };
const STAGES_INIT: Stage[] = [
  { text: "1. Client-side SHA-256 hashing", tone: "idle" },
  { text: "2. Server locks exact UTC start time", tone: "idle" },
  { text: "3. Upload to vault storage", tone: "idle" },
  { text: "4. Gemini AI safety scan & seal", tone: "idle" },
];
const TONE: Record<Stage["tone"], string> = {
  idle: "text-ink-3", active: "text-ink font-semibold", done: "text-brand", warn: "text-warn-ink", fail: "text-danger-ink font-bold",
};

const field = "w-full rounded-xl bg-field text-ink border border-line px-3 py-2 text-sm placeholder:text-ink-3 focus:outline-hidden focus:border-brand";

function StudioPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const start = useServerFn(startUpload);
  const finalize = useServerFn(finalizeUpload);
  const resolve = useServerFn(resolveNsfw);

  const [tab, setTab] = useState<MediaType>("picture");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sessionUploadedBytes, setSessionUploadedBytes] = useState(0);
  const [visibility, setVisibility] = useState<"public" | "private" | "scheduled">("public");
  const [accessCode, setAccessCode] = useState("");
  const [revealLocal, setRevealLocal] = useState("");
  const [recipient, setRecipient] = useState("");
  const [caption, setCaption] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stages, setStages] = useState<Stage[] | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [nsfw, setNsfw] = useState<{ id: string; reason: string } | null>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!file) { setPreview(null); return undefined; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  useEffect(() => {
    try {
      const saved = Number(sessionStorage.getItem("zp_session_uploaded_bytes"));
      if (Number.isSafeInteger(saved) && saved > 0) setSessionUploadedBytes(saved);
    } catch (error) {
      console.error("Unable to read the upload total for this browser session.", error);
    }
  }, []);

  useEffect(() => {
    if (!recording) return undefined;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const sizeError = file ? (() => { const c = checkMedia(tab, file.size, file.type); return c.ok ? null : c.error; })() : null;
  const sessionTotal = sessionUploadedBytes + (file?.size ?? 0);
  const sessionCapExceeded = !!file && !checkSession(sessionTotal).ok;
  const pdfWarning = !!file && pdfNeedsWarning(tab, file.size);

  function pick(f: File | undefined) {
    setBlockedReason(null);
    setFile(f ?? null);
  }

  function mediaTypeForFile(f: File): MediaType | null {
    if (f.type.startsWith("audio/")) return "voice";
    if (f.type.startsWith("image/")) return "picture";
    if (f.type.startsWith("video/")) return "video";
    if (f.type === "application/pdf") return "pdf";
    return null;
  }

  function dragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(true);
  }

  function dragLeave(event: DragEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setDragging(false);
  }

  function dropFile(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    if (recording) {
      toast.error("Stop recording before dropping a file.");
      return;
    }
    const dropped = event.dataTransfer.files;
    if (dropped.length !== 1) {
      toast.error("Please drop one media file per capsule.");
      return;
    }
    const file = dropped.item(0);
    if (!file) {
      toast.error("The dropped file could not be read. Please try again.");
      return;
    }
    const mediaType = mediaTypeForFile(file);
    if (!mediaType) {
      toast.error("Please drop a supported audio, image, video, or PDF file.");
      return;
    }
    setTab(mediaType);
    pick(file);
  }

  function switchTab(t: MediaType) {
    if (recording) return;
    setTab(t);
    setFile(null);
    setDragging(false);
  }

  async function toggleRecord() {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
        pick(new File(chunks, `voice-note-${Date.now()}.${ext}`, { type: type.split(";")[0] ?? "audio/webm" }));
        setRecording(false);
      };
      recRef.current = rec;
      setSeconds(0);
      setMicError(false);
      rec.start();
      setRecording(true);
    } catch {
      setMicError(true);
    }
  }

  const setStage = (i: number, s: Stage) => setStages((prev) => (prev ? prev.map((x, j) => (j === i ? s : x)) : prev));

  async function seal() {
    setBlockedReason(null);
    if (!file) { toast.error("Record or choose a media file first."); return; }
    if (sizeError) { toast.error(sizeError); return; }
    const sessionCheck = checkSession(sessionTotal);
    if (!sessionCheck.ok) { toast.error(sessionCheck.error); return; }
    if (!caption.trim()) { toast.error("Write a Visible Note for the receiver."); return; }
    if (!accepted) { toast.error("Please accept the Terms & Conditions first."); return; }
    if (visibility === "private" && accessCode.trim().length < 4) { toast.error("Access code needs at least 4 characters."); return; }
    let revealAt: string | undefined;
    if (visibility === "scheduled") {
      if (!revealLocal) { toast.error("Choose when the capsule should open."); return; }
      revealAt = new Date(revealLocal).toISOString();
    }

    setBusy(true);
    setStages(STAGES_INIT.map((s) => ({ ...s })));
    try {
      setStage(0, { text: "1. Computing SHA-256…", tone: "active" });
      const sha256 = await sha256Hex(await file.arrayBuffer());
      setStage(0, { text: `1. SHA-256: ${sha256.slice(0, 24)}…`, tone: "done" });

      setStage(1, { text: "2. Asking the server to lock the UTC start time…", tone: "active" });
      const started = await start({
        data: {
          mediaType: tab,
          fileName: file.name.slice(0, 200) || "upload",
          mimeType: file.type,
          fileSize: file.size,
          sha256,
          caption: caption.trim(),
          visibility,
          ...(visibility === "private" ? { accessCode: accessCode.trim() } : {}),
          ...(revealAt ? { revealAt } : {}),
          ...(recipient.trim() ? { recipientHandle: recipient.trim() } : {}),
        },
      });
      if (!started.ok) { setStage(1, { text: `2. ${started.error}`, tone: "fail" }); toast.error(started.error); return; }
      setStage(1, { text: `2. Locked start time: ${formatUtc(started.uploadStartedAt)}`, tone: "done" });

      setStage(2, { text: `3. Uploading ${formatBytes(file.size)}…`, tone: "active" });
      const put = await fetch(started.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!put.ok) { setStage(2, { text: "3. Upload failed", tone: "fail" }); toast.error("Upload failed. Please try again."); return; }
      const uploadedTotal = sessionUploadedBytes + file.size;
      setSessionUploadedBytes(uploadedTotal);
      try {
        sessionStorage.setItem("zp_session_uploaded_bytes", String(uploadedTotal));
      } catch (error) {
        console.error("Unable to save the upload total for this browser session.", error);
      }
      setStage(2, { text: "3. Uploaded to vault storage", tone: "done" });

      setStage(3, { text: "4. Running Gemini AI safety scan…", tone: "active" });
      const fin = await finalize({ data: { id: started.id } });
      if (!fin.ok) { setStage(3, { text: `4. ${fin.error}`, tone: "fail" }); toast.error(fin.error); return; }
      if (fin.outcome === "blocked") {
        setStage(3, { text: "4. AI safety scan: ILLEGAL CONTENT BLOCKED", tone: "fail" });
        setBlockedReason(fin.reason);
        return;
      }
      if (fin.outcome === "nsfw") {
        setStage(3, { text: "4. NSFW / violence detected — waiting for your decision", tone: "warn" });
        setNsfw({ id: started.id, reason: fin.reason });
        return;
      }
      setStage(3, { text: "4. Passed safety scan — sealed", tone: "done" });
      done(started.id);
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong while sealing. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function done(id: string) {
    toast.success("Capsule sealed to vault!");
    qc.invalidateQueries({ queryKey: ["feed"] });
    setFile(null); setCaption(""); setStages(null);
    navigate({ to: "/vault", search: { sealed: id } });
  }

  async function decideNsfw(proceed: boolean) {
    if (!nsfw) return;
    const id = nsfw.id;
    setNsfw(null);
    const res = await resolve({ data: { id, proceed } });
    if (!res.ok) { toast.error("Could not save your decision."); return; }
    if (proceed) done(id);
    else { setStages(null); toast("Upload cancelled and file removed."); }
  }

  const tabCls = (t: MediaType) => `py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 ${tab === t ? "border-brand text-brand bg-surface" : "border-transparent text-ink-3"}`;
  const dropzone = "block rounded-xl border-2 border-dashed border-line-strong bg-page p-8 text-center cursor-pointer hover:border-brand transition-colors";

  return (
    <section className="space-y-6">
      <div className="bg-surface rounded-2xl border border-line overflow-hidden shadow-vault">
        <div className="p-5 sm:p-6 border-b border-line">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-brand-soft text-brand border border-brand-line text-[11px] font-mono font-semibold mb-2">CRYPTOGRAPHIC SEALING + AI SAFETY SCAN</span>
          <h1 className="text-xl font-bold text-ink">Seal New Media Capsule</h1>
          <p className="text-xs text-ink-3 mt-1">Limits: <strong>Photos ≤ 2 MB</strong> • <strong>Videos ≤ 20 MB</strong> • <strong>Voice notes ≤ 10 MB</strong> • <strong>PDFs warn above 5 MB</strong>. The total per browser session is capped at 100 MB. Upload start time is set by the server in UTC.</p>
        </div>

        <div className="grid grid-cols-4 border-b border-line bg-page" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "voice"} className={tabCls("voice")} onClick={() => switchTab("voice")}>Voice Note</button>
          <button type="button" role="tab" aria-selected={tab === "picture"} className={tabCls("picture")} onClick={() => switchTab("picture")}>Picture (≤ 2 MB)</button>
          <button type="button" role="tab" aria-selected={tab === "video"} className={tabCls("video")} onClick={() => switchTab("video")}>Video (≤ 20 MB)</button>
          <button type="button" role="tab" aria-selected={tab === "pdf"} className={tabCls("pdf")} onClick={() => switchTab("pdf")}>PDF</button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {tab === "voice" && !file && (
            <div onDragOver={dragOver} onDragLeave={dragLeave} onDrop={dropFile} className={`rounded-xl border-2 border-dashed ${dragging ? "border-brand" : "border-line"} bg-page p-5 flex flex-col items-center gap-3 text-center transition-colors`}>
              <p className="text-xs text-ink-3">Drop an audio file here, or use the recording controls</p>
              <div className="flex items-center gap-2 text-xs font-mono text-ink-3">
                <span className={`w-2 h-2 rounded-full ${recording ? "bg-danger-ink animate-pulse" : "bg-ink-3"}`} />
                {recording ? "RECORDING" : "READY TO RECORD"}
              </div>
              {recording && (
                <div className="flex items-center gap-1.5 h-8" aria-hidden>
                  {[0, 1, 2, 3, 4].map((i) => <span key={i} className="wave-bar w-1.5 h-8 rounded bg-brand" style={{ animationDelay: `${i * 0.15}s` }} />)}
                </div>
              )}
              <div className="font-mono text-2xl font-bold text-ink tabular-nums">{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</div>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={toggleRecord} className="px-4 py-2 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-bold text-xs">{recording ? "Stop Recording" : "Start Recording"}</button>
                <label className="px-4 py-2 rounded-xl bg-panel border border-line text-ink-2 font-semibold text-xs cursor-pointer">
                  Upload Audio File
                  <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
              {micError && <p className="text-xs text-danger-ink">Microphone unavailable. Please upload an audio file instead.</p>}
            </div>
          )}
          {tab !== "voice" && !file && (
            <label onDragOver={dragOver} onDragLeave={dragLeave} onDrop={dropFile} className={`${dropzone} ${dragging ? "border-brand" : ""}`}>
              <input type="file" accept={tab === "picture" ? "image/*" : tab === "video" ? "video/*" : "application/pdf"} className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              <p className="text-sm font-semibold text-ink">Drop a {tab} here or click to browse</p>
              <p className="text-xs text-ink-3 mt-1">{tab === "picture" ? "JPG, PNG, WEBP — up to 2 MB" : tab === "video" ? "MP4, WEBM, MOV — up to 20 MB" : "PDF documents — warning above 5 MB"}</p>
            </label>
          )}
          {file && preview && (
            <div className="rounded-xl border border-line bg-page p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">Ready <span className="font-mono text-ink-3">({file.name} • {formatBytes(file.size)})</span></span>
                <button type="button" onClick={() => setFile(null)} className="text-danger-ink hover:underline">Clear</button>
              </div>
              {tab === "voice" && <audio controls src={preview} className="w-full" />}
              {tab === "picture" && <img src={preview} alt="Selected file preview" className="max-h-64 mx-auto rounded-lg object-contain" />}
              {tab === "video" && <video controls src={preview} className="max-h-64 mx-auto rounded-lg" />}
              {tab === "pdf" && <iframe src={preview} title="Selected PDF preview" className="w-full h-96 rounded-lg border border-line bg-white" />}
            </div>
          )}
          {pdfWarning && (
            <div role="status" className="p-4 rounded-xl bg-warn-bg border border-warn-line text-warn-ink text-xs space-y-1">
              <div className="font-bold">⚠ PDF exceeds 5 MB</div>
              <p>This PDF is {formatBytes(file.size)}. PDFs over 5 MB may incur additional storage and bandwidth costs, but can still be uploaded.</p>
            </div>
          )}
          {sessionCapExceeded && file && (
            <div role="alert" className="p-4 rounded-xl bg-danger-bg border border-danger-line text-danger-ink text-xs space-y-1">
              <div className="font-bold">⚠ 100 MB browser-session limit exceeded</div>
              <p>Selected file: {formatSessionMegabytes(file.size)}. Including {formatSessionMegabytes(sessionUploadedBytes)} already uploaded this session, the total would be {formatSessionMegabytes(sessionTotal)}. Remove or shrink the file to continue.</p>
            </div>
          )}
          {sizeError && !sessionCapExceeded && (
            <div role="alert" className="p-4 rounded-xl bg-danger-bg border border-danger-line text-danger-ink text-xs space-y-2">
              <div className="font-bold">⚠ File can't be sealed</div>
              <p>{sizeError} This file is {file ? formatBytes(file.size) : ""}. Please pick a smaller file.</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink-2">Visibility &amp; Delivery Mode</span>
              <select value={visibility} onChange={(e) => setVisibility(e.target.value as typeof visibility)} className={field}>
                <option value="public">Public Vault (visible, behind consent gate)</option>
                <option value="private">Private Vault (locked behind an access code)</option>
                <option value="scheduled">Scheduled Time-Capsule (opens at a chosen time)</option>
              </select>
            </label>
            {visibility === "private" && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-ink-2">Special Access Code</span>
                <input value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="At least 4 characters" className={`${field} font-mono`} />
              </label>
            )}
            {visibility === "scheduled" && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-ink-2">Reveal Time &amp; Optional Recipient</span>
                <div className="flex flex-wrap gap-2">
                  {[["+1 min", 60], ["+1 hour", 3600], ["+1 day", 86400]].map(([l, s]) => (
                    <button key={l} type="button" className="px-2.5 py-1 rounded-lg bg-panel border border-line text-[11px] font-mono text-ink-2"
                      onClick={() => {
                        const d = new Date(Date.now() + Number(s) * 1000);
                        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
                        setRevealLocal(d.toISOString().slice(0, 16));
                      }}>{l}</button>
                  ))}
                </div>
                <input aria-label="Reveal time" type="datetime-local" value={revealLocal} onChange={(e) => setRevealLocal(e.target.value)} className={field} />
                <input aria-label="Recipient handle" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Optional recipient handle (e.g. @alex_m)" className={`${field} font-mono`} />
              </div>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink-2">Visible Note (shown to the viewer before they choose to reveal the media)</span>
            <textarea rows={3} maxLength={2000} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Describe this capsule. Receivers read this note before deciding to reveal or decline the media…" className={field} />
          </label>

          <div className="flex items-start gap-2.5 text-xs text-ink-2">
            <input id="terms" type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 accent-[var(--zp-accent)]" />
            <span>
              <label htmlFor="terms">I agree to the </label>
              <button type="button" onClick={() => setTermsOpen(true)} className="text-brand hover:underline font-semibold">Terms &amp; Conditions</button>
              <label htmlFor="terms">. I understand ZeitPause is an <strong>unofficial evidence vault</strong> with no guarantee of legal admissibility.</label>
            </span>
          </div>

          {blockedReason && (
            <div role="alert" className="p-4 rounded-xl bg-danger-bg border border-danger-line text-danger-ink text-xs space-y-1">
              <div className="font-bold">UPLOAD BLOCKED — ILLEGAL CONTENT DETECTED BY AI SAFETY SCAN</div>
              <p>{blockedReason} The file was removed from storage.</p>
            </div>
          )}

          {stages && (
            <div className="p-4 rounded-xl bg-page border border-line font-mono text-xs space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-brand font-semibold mb-1">4-Stage Sealing Pipeline</div>
              {stages.map((s, i) => (
                <div key={i} className={TONE[s.tone]}>{s.tone === "done" ? "✓ " : s.tone === "fail" ? "✕ " : s.tone === "warn" ? "⚠ " : s.tone === "active" ? "◉ " : "○ "}{s.text}</div>
              ))}
            </div>
          )}

          <button type="button" disabled={busy || !!sizeError || sessionCapExceeded} onClick={seal} className="w-full py-3 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-bold text-sm disabled:opacity-50">
            {busy ? "Sealing…" : "Hash, Lock UTC, Scan & Seal Capsule"}
          </button>
        </div>
      </div>

      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} />
      <AlertDialog open={!!nsfw}>
        <AlertDialogContent className="bg-surface border-line">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">AI Safety Warning — NSFW / Violence</AlertDialogTitle>
            <AlertDialogDescription>
              This media will be tagged NSFW / VIOLENCE and viewers will be warned before revealing it. {nsfw?.reason}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => decideNsfw(false)}>Cancel Upload</AlertDialogCancel>
            <AlertDialogAction onClick={() => decideNsfw(true)}>Proceed with NSFW Tag</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
