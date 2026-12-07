import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { initials, myProfileQuery } from "@/lib/profile";
import { ThemeSwitcher } from "@/components/vault/ThemeSwitcher";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Account — ZeitPause" },
      { name: "description", content: "Manage your ZeitPause profile." },
      { property: "og:title", content: "Account — ZeitPause" },
      { property: "og:description", content: "Manage your ZeitPause profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const qc = useQueryClient();
  const { data: profile } = useQuery(myProfileQuery);
  const [name, setName] = useState("");
  useEffect(() => { if (profile) setName(profile.display_name); }, [profile]);

  const save = useMutation({
    mutationFn: async () => {
      const n = name.trim();
      if (n.length < 2 || n.length > 50) throw new Error("Display names need 2–50 characters.");
      if (!profile) return;
      const { error } = await supabase.from("profiles").update({ display_name: n }).eq("id", profile.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Name saved"); qc.invalidateQueries({ queryKey: ["my-profile"] }); qc.invalidateQueries({ queryKey: ["feed"] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  return (
    <section className="max-w-2xl space-y-6">
      <div className="bg-surface rounded-2xl border border-line p-6 shadow-vault space-y-5">
        <h1 className="text-lg font-bold text-ink">Account &amp; Profile</h1>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-brand-soft text-brand border border-brand-line font-bold text-xl flex items-center justify-center">{initials(profile?.display_name ?? "ZP")}</div>
          <div className="min-w-0">
            <div className="font-mono text-sm text-ink">@{profile?.handle}</div>
            <div className="text-xs text-ink-3 truncate">{profile?.email}</div>
          </div>
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink-2">Display Name</span>
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} className="flex-1 min-w-0 rounded-xl bg-field text-ink border border-line px-3 py-2 text-sm focus:outline-hidden focus:border-brand" />
            <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className="px-4 py-2 rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-semibold text-xs disabled:opacity-60">Save Name</button>
          </div>
        </label>
        <p className="text-[11px] text-ink-3">Your @handle is permanent so your sealed capsules stay attributable.</p>
      </div>
      <div className="bg-surface rounded-2xl border border-line p-6 shadow-vault flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-ink">Theme</div>
          <div className="text-xs text-ink-3">Saved on this device.</div>
        </div>
        <ThemeSwitcher />
      </div>
    </section>
  );
}
