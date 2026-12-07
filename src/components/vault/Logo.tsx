export function Logo({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 64 64" fill="none" aria-label="zeitpause logo">
      <path d="M22 14C25 9 39 9 42 14" stroke="var(--zp-logo-ring-2)" strokeWidth="3" strokeLinecap="round" />
      <rect x="29.5" y="13" width="5" height="5" rx="1" fill="var(--zp-logo-ring-2)" />
      <rect x="26" y="12" width="12" height="2.5" rx="1.25" fill="var(--zp-logo-ring)" />
      <path d="M12 22C10 17 15 12 20 14L24 19L15 26L12 22Z" fill="var(--zp-logo-ring)" />
      <path d="M52 22C54 17 49 12 44 14L40 19L49 26L52 22Z" fill="var(--zp-logo-ring)" />
      <path d="M19 52L14 58" stroke="var(--zp-logo-ring-2)" strokeWidth="4" strokeLinecap="round" />
      <path d="M45 52L50 58" stroke="var(--zp-logo-ring-2)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="36" r="20" fill="var(--zp-logo-face)" stroke="var(--zp-logo-ring)" strokeWidth="4" />
      <path d="M32 16A20 20 0 0 1 32 56" stroke="var(--zp-logo-ring-2)" strokeWidth="4" fill="none" />
      <line x1="32" y1="20" x2="32" y2="23" stroke="var(--zp-text-muted)" strokeWidth="2" strokeLinecap="round" />
      <line x1="32" y1="49" x2="32" y2="52" stroke="var(--zp-text-muted)" strokeWidth="2" strokeLinecap="round" />
      <line x1="16" y1="36" x2="19" y2="36" stroke="var(--zp-text-muted)" strokeWidth="2" strokeLinecap="round" />
      <line x1="45" y1="36" x2="48" y2="36" stroke="var(--zp-text-muted)" strokeWidth="2" strokeLinecap="round" />
      <text x="32" y="42" textAnchor="middle" fill="var(--zp-logo-ring)" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="16" letterSpacing="-0.5">ZP</text>
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="font-bold text-xl tracking-tight text-ink">
      zeit<span className="text-brand">pause</span>
    </span>
  );
}
