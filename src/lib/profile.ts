import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const myProfileQuery = queryOptions({
  queryKey: ["my-profile"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data } = await supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle();
    return data ? { ...data, email: u.user.email ?? "" } : null;
  },
});

export const blockedQuery = queryOptions({
  queryKey: ["blocked"],
  queryFn: async () => {
    const { data } = await supabase.from("blocked_senders").select("id, blocked_handle").order("created_at");
    return data ?? [];
  },
});

export function initials(name: string) {
  return name.replace("@", "").split(/[\s_]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "ZP";
}

export const HANDLE_RE = /^[a-z0-9_]{3,24}$/;
const BANNED = ["admin", "official", "support", "zeitpause", "moderator"];
export function validateHandle(raw: string): string | null {
  const h = raw.trim().replace(/^@/, "").toLowerCase();
  if (!HANDLE_RE.test(h)) return "Handles use 3–24 letters, numbers or underscores.";
  if (BANNED.some((b) => h.includes(b))) return "That handle is reserved.";
  return null;
}
