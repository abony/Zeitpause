import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo, Wordmark } from "@/components/vault/Logo";
import { ThemeSwitcher } from "@/components/vault/ThemeSwitcher";
import { LiveClocks } from "@/components/vault/LiveClocks";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ZeitPause — The Timestamped Media Vault" },
      { name: "description", content: "Seal photos, videos and voice notes with a server-locked UTC timestamp and SHA-256 fingerprint." },
      { property: "og:title", content: "ZeitPause — The Timestamped Media Vault" },
      { property: "og:description", content: "Seal photos, videos and voice notes with a server-locked UTC timestamp and SHA-256 fingerprint." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  ["Server-locked UTC", "The upload start time is stamped by the server, never by your device."],
  ["SHA-256 fingerprint", "Every file gets a fingerprint anyone can re-check against a downloaded copy."],
  ["AI safety scan", "Illegal content is refused; sensitive content is tagged and gated."],
  ["Time-capsules", "Public, private with an access code, or opening at a time you choose."],
] as const;

const USE_CASES = [
  ["Protect Creative Work", "Timestamp drafts, designs, or code before sharing them."],
  ["Document Apartment Handovers", "Seal move-in or move-out photos and videos with a verifiable time."],
  ["Seal Client Deliverables", "Record exact delivery times and file integrity for project milestones."],
] as const;

function Index() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><Logo /><Wordmark /></div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Link to="/auth" className="px-4 py-2 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-semibold text-xs">Sign in</Link>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-16 space-y-14">
        <div className="max-w-2xl space-y-5">
          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-brand-soft text-brand border border-brand-line text-[11px] font-mono font-semibold">UNOFFICIAL TAMPER-EVIDENT VAULT</span>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-ink">Pause the moment. <span className="text-brand">Prove the time.</span></h1>
          <p className="text-ink-2">Seal photos, videos and voice notes with a server-locked UTC timestamp and a SHA-256 fingerprint. Share them openly, behind a code, or as a time-capsule that opens later.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/vault" className="px-5 py-3 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-bold text-sm">Open your vault</Link>
            <LiveClocks />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="bg-surface border border-line rounded-2xl p-5 shadow-vault space-y-1.5">
              <div className="text-sm font-bold text-ink">{t}</div>
              <p className="text-xs text-ink-3">{d}</p>
            </div>
          ))}
        </div>
        <section aria-labelledby="use-cases-title" className="space-y-5">
          <div className="max-w-2xl space-y-2">
            <h2 id="use-cases-title" className="text-2xl font-bold tracking-tight text-ink">Real-World Use Cases</h2>
            <p className="text-sm text-ink-2">Create a timestamped, tamper-evident record for everyday moments that matter.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {USE_CASES.map(([title, description]) => (
              <article key={title} className="bg-surface border border-line rounded-2xl p-5 shadow-vault space-y-2">
                <h3 className="text-sm font-bold text-ink">{title}</h3>
                <p className="text-xs leading-relaxed text-ink-3">{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section aria-labelledby="timestamp-proof-title" className="bg-surface border border-line rounded-2xl p-6 sm:p-8 shadow-vault space-y-3">
          <h2 id="timestamp-proof-title" className="text-xl font-bold tracking-tight text-ink">What Cryptographic Timestamping Proves</h2>
          <p className="max-w-4xl text-sm leading-relaxed text-ink-2">
            Zeitpause records that a specific file existed unchanged at a specific UTC time by preserving its upload timestamp and SHA-256 fingerprint. This is supporting technical evidence only; it is not a substitute for a notary, legal advice, or a court-certified service.
          </p>
        </section>
      </main>
    </div>
  );
}
