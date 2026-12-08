import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { deleteCapsule, getFeed, getMediaUrl, type FeedItem } from "@/lib/vault.functions";
import { initials, myProfileQuery } from "@/lib/profile";
import { CapsuleCard } from "@/components/vault/CapsuleCard";
import { CertificateDialog } from "@/components/vault/CertificateDialog";
import { buildProofCertificateHtml } from "@/lib/proof-certificate";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const FILTERS = ["all", "public", "private", "scheduled", "incoming"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABELS: Record<Filter, string> = { all: "All", public: "Public", private: "Private Vault", scheduled: "Scheduled", incoming: "Incoming" };

export const Route = createFileRoute("/_authenticated/vault")({
  validateSearch: (s: Record<string, unknown>): { filter?: Filter | undefined; q?: string | undefined; sealed?: string | undefined } => {
    const f = s["filter"];
    const out: { filter?: Filter | undefined; q?: string | undefined; sealed?: string | undefined } = {};
    if (typeof f === "string" && (FILTERS as readonly string[]).includes(f)) out.filter = f as Filter;
    if (typeof s["q"] === "string") out.q = s["q"];
    if (typeof s["sealed"] === "string") out.sealed = s["sealed"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Vault — ZeitPause" },
      { name: "description", content: "Your sealed capsules and incoming time-capsules." },
      { property: "og:title", content: "Vault — ZeitPause" },
      { property: "og:description", content: "Your sealed capsules and incoming time-capsules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VaultPage,
});

function VaultPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter = search.filter ?? "all";
  const q = search.q ?? "";
  const qc = useQueryClient();
  const fetchFeed = useServerFn(getFeed);
  const fetchUrl = useServerFn(getMediaUrl);
  const removeCapsule = useServerFn(deleteCapsule);
  const { data: profile } = useQuery(myProfileQuery);

  const [codes, setCodes] = useState<string[]>([]);
  const [codeInput, setCodeInput] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [revealing, setRevealing] = useState<string | null>(null);
  const [inspect, setInspect] = useState<FeedItem | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const feed = useQuery({
    queryKey: ["feed", codes],
    queryFn: () => fetchFeed({ data: { codes } }),
  });

  const items = useMemo(() => {
    const all = feed.data?.items ?? [];
    return all.filter((r) => {
      if (filter === "public" && (r.visibility !== "public" || r.isIncoming)) return false;
      if (filter === "private" && r.visibility !== "private") return false;
      if (filter === "scheduled" && r.visibility !== "scheduled") return false;
      if (filter === "incoming" && !r.isIncoming) return false;
      if (q) {
        const n = q.toLowerCase();
        return r.caption.toLowerCase().includes(n) || r.sender.handle.includes(n) || r.sha256.includes(n) || r.id.toLowerCase().includes(n);
      }
      return true;
    });
  }, [feed.data, filter, q]);

  const block = useMutation({
    mutationFn: async (handle: string) => {
      if (!profile) return;
      const { error } = await supabase.from("blocked_senders").insert({ user_id: profile.id, blocked_handle: handle });
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: (_d, handle) => {
      toast.success(`Blocked @${handle}`);
      qc.invalidateQueries({ queryKey: ["blocked"] });
      qc.invalidateQueries({ queryKey: ["feed"] });
    },
  });

  const decline = useMutation({
    mutationFn: async (id: string) => {
      if (!profile) return;
      const { error } = await supabase.from("capsule_declines").insert({ user_id: profile.id, capsule_id: id });
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => { toast("Capsule declined"); qc.invalidateQueries({ queryKey: ["feed"] }); },
  });

  const del = useMutation({
    mutationFn: (id: string) => removeCapsule({ data: { id } }),
    onSuccess: () => { toast("Media removed — tombstone kept"); qc.invalidateQueries({ queryKey: ["feed"] }); },
  });

  async function reveal(item: FeedItem) {
    setRevealing(item.id);
    try {
      let res = await fetchUrl({ data: { id: item.id } });
      if (!res.ok && item.visibility === "private") {
        for (const c of codes) {
          res = await fetchUrl({ data: { id: item.id, code: c } });
          if (res.ok) break;
        }
      }
      if (res.ok) setUrls((u) => ({ ...u, [item.id]: res.url }));
      else toast.error(res.error);
    } finally {
      setRevealing(null);
    }
  }

  function unlock() {
    const c = codeInput.trim();
    if (!c) return;
    if (!codes.includes(c)) setCodes([...codes, c]);
    setCodeInput("");
    toast("Access code applied");
  }

  async function downloadCertificate(item: FeedItem) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to open the printable certificate.");
      return;
    }
    printWindow.opener = null;
    printWindow.document.write(
      "<!doctype html><title>Preparing certificate</title><p>Preparing proof certificate…</p>",
    );
    printWindow.document.close();

    try {
      const capsuleUrl = new URL("/vault", window.location.origin);
      capsuleUrl.searchParams.set("q", item.id);
      const qrDataUrl = await QRCode.toDataURL(capsuleUrl.toString(), {
        errorCorrectionLevel: "H",
        margin: 1,
        width: 280,
      });
      printWindow.document.open();
      printWindow.document.write(buildProofCertificateHtml(item, capsuleUrl.toString(), qrDataUrl));
      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      console.error("downloadProofCertificate", error);
      toast.error("Could not create the proof certificate.");
    }
  }

  const activeCount = (feed.data?.items ?? []).filter((r) => !r.deletedAt).length;
  const chip = "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap";

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-surface rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-vault">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-brand-soft text-brand border border-brand-line font-bold text-lg flex items-center justify-center shrink-0">
              {initials(profile?.display_name ?? "ZP")}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-ink truncate">{profile?.display_name ?? "…"}</h1>
                <span className="text-xs font-mono text-ink-3 bg-page px-2 py-0.5 rounded border border-line">@{profile?.handle}</span>
              </div>
              <p className="text-xs text-ink-3 mt-1">All media stays hidden behind a consent gate until you approve it. Timestamps show server-locked UTC and your local time.</p>
            </div>
          </div>
          <span className="text-xs font-mono text-ink-3 shrink-0"><strong className="text-brand text-sm">{activeCount}</strong> Active Capsules</span>
        </div>
        <div className="bg-surface rounded-2xl border border-line p-5 flex flex-col justify-between gap-3 shadow-vault">
          <span className="text-xs font-semibold text-ink">Private Vault Access Code</span>
          <div className="flex gap-2">
            <input
              aria-label="Access code"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") unlock(); }}
              placeholder="Enter access code"
              className="flex-1 min-w-0 rounded-xl bg-field text-ink border border-line px-3 py-2 text-xs font-mono placeholder:text-ink-3 focus:outline-hidden focus:border-brand"
            />
            <button type="button" onClick={unlock} className="px-3.5 py-2 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-semibold text-xs shrink-0">Unlock</button>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => navigate({ to: ".", search: (p) => ({ ...p, filter: f === "all" ? undefined : f }) })}
              className={`${chip} ${filter === f ? "bg-brand text-brand-ink" : "bg-surface text-ink-2 border border-line"}`}
            >
              {FILTER_LABELS[f]}
            </button>
          ))}
        </div>
        <input
          aria-label="Search capsules"
          value={q}
          onChange={(e) => navigate({ to: ".", search: (p) => ({ ...p, q: e.target.value || undefined }), replace: true })}
          placeholder="Search note, sender, or SHA-256..."
          className="w-full sm:w-72 px-3.5 py-1.5 rounded-xl bg-field text-ink border border-line text-xs placeholder:text-ink-3 focus:outline-hidden focus:border-brand"
        />
      </div>

      {feed.isLoading ? (
        <div className="space-y-4">{[0, 1].map((i) => <div key={i} className="h-48 rounded-2xl bg-surface border border-line animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-line p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-ink">No matching capsules found.</p>
          <p className="text-xs text-ink-3">Clear your filter, unblock a sender, or <Link to="/studio" className="text-brand hover:underline">seal a new capsule</Link>.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {items.map((r) => (
            <CapsuleCard
              key={r.id}
              item={r}
              highlight={r.id === search.sealed}
              mediaUrl={urls[r.id] ?? null}
              revealing={revealing === r.id}
              onReveal={() => reveal(r)}
              onDecline={() => decline.mutate(r.id)}
              onBlock={() => block.mutate(r.sender.handle)}
              onDelete={() => setToDelete(r.id)}
              onInspect={() => setInspect(r)}
              onDownloadCertificate={() => { void downloadCertificate(r); }}
              onCopyHash={() => { navigator.clipboard.writeText(r.sha256); toast("SHA-256 copied"); }}
            />
          ))}
        </div>
      )}

      <CertificateDialog item={inspect} onClose={() => setInspect(null)} />
      <AlertDialog open={!!toDelete} onOpenChange={(o) => { if (!o) setToDelete(null); }}>
        <AlertDialogContent className="bg-surface border-line">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-ink">Remove Media &amp; Leave Tombstone?</AlertDialogTitle>
            <AlertDialogDescription>This permanently erases the media file and leaves an audit tombstone keeping the original UTC upload start time and SHA-256 hash.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (toDelete) del.mutate(toDelete); setToDelete(null); }}>Remove &amp; Leave Tombstone</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
