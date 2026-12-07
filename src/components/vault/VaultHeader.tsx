import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { blockedQuery, initials, myProfileQuery } from "@/lib/profile";
import { Logo, Wordmark } from "./Logo";
import { LiveClocks } from "./LiveClocks";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { TermsDialog } from "./TermsDialog";

const tabBase = "px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap border";
const pill = "px-3 py-1.5 rounded-xl bg-panel border border-line text-xs font-medium text-ink-2 hover:opacity-90";

export function VaultHeader() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: profile } = useQuery(myProfileQuery);
  const { data: blocked = [] } = useQuery(blockedQuery);
  const [termsOpen, setTermsOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);

  const unblock = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("blocked_senders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blocked"] });
      qc.invalidateQueries({ queryKey: ["feed"] });
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 bg-surface border-b border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <div className="flex items-center gap-2">
                <Wordmark />
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-panel text-ink-2 border border-line">UNOFFICIAL VAULT</span>
              </div>
              <p className="text-[11px] text-ink-3 leading-none mt-0.5">Tamper-Evident Timestamped Media &amp; Time-Capsules</p>
            </div>
          </div>
          <LiveClocks />
          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitcher />
            <Link to="/account" className="px-2.5 py-1.5 rounded-xl bg-panel border border-line hover:opacity-90 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-brand-soft text-brand border border-brand-line flex items-center justify-center text-[10px] font-bold">
                {initials(profile?.display_name ?? "ZP")}
              </span>
              <span className="text-xs font-mono font-semibold text-ink">@{profile?.handle ?? "…"}</span>
            </Link>
            <button type="button" className={`${pill} flex items-center gap-1.5`} onClick={() => setBlockedOpen(true)}>
              Blocked
              <span className="px-1.5 rounded-full bg-danger-bg text-danger-ink border border-danger-line font-mono text-[10px] font-bold">{blocked.length}</span>
            </button>
            <button type="button" className={pill} onClick={() => setTermsOpen(true)}>Terms</button>
            <button type="button" className={pill} onClick={signOut}>Sign out</button>
          </div>
        </div>
        <nav className="flex items-center gap-2 pt-2 border-t border-line overflow-x-auto">
          {([
            ["/vault", "Vault & Incoming Feed"],
            ["/studio", "Upload & Seal Studio"],
            ["/account", "Account"],
          ] as const).map(([to, label]) => (
            <Link
              key={to}
              to={to}
              className={tabBase}
              activeProps={{ className: "bg-brand-soft text-brand border-brand-line" }}
              inactiveProps={{ className: "text-ink-3 border-transparent hover:text-ink" }}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} />
      <Dialog open={blockedOpen} onOpenChange={setBlockedOpen}>
        <DialogContent className="max-w-md bg-surface border-line">
          <DialogHeader><DialogTitle className="text-ink">Blocked Senders</DialogTitle></DialogHeader>
          <p className="text-xs text-ink-3">Capsules from blocked senders are hidden from your feed.</p>
          <div className="space-y-2">
            {blocked.length === 0 && <p className="text-sm text-ink-3">You haven't blocked anyone.</p>}
            {blocked.map((b) => (
              <div key={b.id} className="flex items-center justify-between p-2.5 rounded-xl bg-page border border-line">
                <span className="font-mono text-sm text-ink">@{b.blocked_handle}</span>
                <button type="button" onClick={() => unblock.mutate(b.id)} className="text-xs font-semibold text-brand hover:underline">Unblock</button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
