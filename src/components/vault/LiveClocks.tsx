import { useEffect, useState } from "react";

export function LiveClocks() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const utc = now ? now.toISOString().slice(11, 19) : "--:--:--";
  const local = now ? now.toLocaleTimeString(undefined, { hour12: false }) : "--:--:--";
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5 sm:gap-3 px-3.5 py-2 rounded-xl bg-page border border-line font-mono text-xs">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-brand animate-pulse motion-reduce:animate-none" />
        <span className="text-ink-3">UTC</span>
        <span className="font-bold text-ink tabular-nums">{utc}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-ink-3">Local</span>
        <span className="font-semibold text-ink-2 tabular-nums">{local}</span>
      </div>
    </div>
  );
}
