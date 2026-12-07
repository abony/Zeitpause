import { THEMES, useTheme } from "@/lib/theme";

const LABELS = { dark: "Dark", light: "Light", warm: "Warm" } as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex items-center p-1 rounded-xl bg-page border border-line text-[11px] font-semibold" role="group" aria-label="Theme mode">
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={theme === t}
          onClick={() => setTheme(t)}
          className={`px-2.5 py-1 rounded-lg transition-colors ${theme === t ? "bg-brand text-brand-ink font-bold" : "text-ink-3 hover:text-ink"}`}
        >
          {LABELS[t]}
        </button>
      ))}
    </div>
  );
}
