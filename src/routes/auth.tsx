import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo, Wordmark } from "@/components/vault/Logo";
import { ThemeSwitcher } from "@/components/vault/ThemeSwitcher";
import { validateHandle } from "@/lib/profile";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — ZeitPause" },
      { name: "description", content: "Sign in or create your ZeitPause vault account." },
      { property: "og:title", content: "Sign in — ZeitPause" },
      { property: "og:description", content: "Sign in or create your ZeitPause vault account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const field = "w-full rounded-xl bg-field text-ink border border-line px-3 py-2 text-sm placeholder:text-ink-3 focus:outline-hidden focus:border-brand";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const hErr = validateHandle(handle);
        if (hErr) { toast.error(hErr); return; }
        const h = handle.trim().replace(/^@/, "").toLowerCase();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/vault",
            data: { display_name: name.trim() || h, handle: h },
          },
        });
        if (error) { toast.error(error.message); return; }
        setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) { toast.error(error.message); return; }
        navigate({ to: "/vault" });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 gap-6">
      <div className="flex items-center gap-3">
        <Logo className="w-12 h-12" />
        <div>
          <Wordmark />
          <p className="text-[11px] text-ink-3">Tamper-Evident Timestamped Media &amp; Time-Capsules</p>
        </div>
      </div>
      <div className="w-full max-w-sm bg-surface border border-line rounded-2xl p-6 shadow-vault space-y-4">
        {sent ? (
          <div className="space-y-2 text-center">
            <h1 className="text-lg font-bold text-ink">Check your email</h1>
            <p className="text-sm text-ink-3">We sent a confirmation link to {email}. Open it to activate your vault.</p>
          </div>
        ) : (
          <>
            <h1 className="text-lg font-bold text-ink">{mode === "signin" ? "Open your vault" : "Create your vault"}</h1>
            <form onSubmit={submit} className="space-y-3">
              {mode === "signup" && (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-2">Display name</span>
                    <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maya Lin" maxLength={50} required />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-2">Handle</span>
                    <input className={`${field} font-mono`} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@maya_lin" required />
                  </label>
                </>
              )}
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">Email</span>
                <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-2">Password</span>
                <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} />
              </label>
              <button disabled={busy} className="w-full rounded-xl bg-brand text-brand-ink hover:bg-brand-hover font-bold text-sm py-2.5 disabled:opacity-60">
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
              </button>
            </form>
            <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")} className="text-xs text-brand hover:underline">
              {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
            </button>
          </>
        )}
      </div>
      <ThemeSwitcher />
    </div>
  );
}
