import { cn } from "@/lib/utils";

/** ClearPath mark: a small constellation whose brightest path is the critical path. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <defs>
        <linearGradient id="cp-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--verified)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--card)" stroke="var(--border)" />
      <path d="M7 22 L13 14 L19 18 L25 9" fill="none" stroke="url(#cp-g)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 14 L12 8 M19 18 L21 24" fill="none" stroke="var(--muted-foreground)" strokeOpacity=".45" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="7" cy="22" r="2.2" fill="var(--primary)" />
      <circle cx="13" cy="14" r="2" fill="var(--primary)" />
      <circle cx="19" cy="18" r="2" fill="var(--primary)" />
      <circle cx="25" cy="9" r="2.6" fill="var(--verified)" />
      <circle cx="12" cy="8" r="1.3" fill="var(--muted-foreground)" fillOpacity=".55" />
      <circle cx="21" cy="24" r="1.3" fill="var(--muted-foreground)" fillOpacity=".55" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">ClearPath</span>
    </span>
  );
}
