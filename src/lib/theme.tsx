import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "dark" | "light" | "warm";
export const THEMES: Theme[] = ["dark", "light", "warm"];
const KEY = "zp_theme";

// Runs before paint so the saved theme never flashes.
export const themeBootScript = `try{var t=localStorage.getItem('${KEY}');if(t==='dark'||t==='light'||t==='warm')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

const Ctx = createContext<{ theme: Theme; setTheme: (t: Theme) => void }>({
  theme: "dark",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  useEffect(() => {
    const t = document.documentElement.getAttribute("data-theme");
    if (t === "light" || t === "warm" || t === "dark") setThemeState(t);
  }, []);
  const setTheme = (t: Theme) => {
    setThemeState(t);
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  };
  return <Ctx.Provider value={{ theme, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
