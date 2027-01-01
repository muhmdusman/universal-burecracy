"use client";

/**
 * ClearPath UI primitives.
 * SegmentedTabs adapts the spring "active pill" shared-layout technique from Watermelon UI
 * "continuous-tabs" / "fluid-tabs" (https://ui.watermelon.sh, MIT), with full tablist keyboard semantics.
 */
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- Card */
export function Card({ className, children, as: As = "div", ...rest }: { className?: string; children: ReactNode; as?: "div" | "section" | "article" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn("card-elevated", className)} {...rest}>
      {children}
    </As>
  );
}

/* ---------------------------------------------------------------- Pills */
export type Tone = "neutral" | "primary" | "verified" | "caution" | "critical";
const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  primary: "bg-sky-soft text-accent-foreground border-[color-mix(in_oklch,var(--primary)_25%,transparent)]",
  verified: "bg-verified-soft text-verified border-[color-mix(in_oklch,var(--verified)_30%,transparent)]",
  caution: "bg-caution-soft text-caution border-[color-mix(in_oklch,var(--caution)_35%,transparent)]",
  critical: "bg-critical-soft text-critical border-[color-mix(in_oklch,var(--critical)_30%,transparent)]",
};

export function Pill({ tone = "neutral", children, className, mono = false, dot = false }: { tone?: Tone; children: ReactNode; className?: string; mono?: boolean; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] leading-4 font-medium whitespace-nowrap",
        mono && "font-mono text-[11px] tabular-nums",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export const severityTone = (s: string): Tone =>
  s === "critical" ? "critical" : s === "high" ? "caution" : s === "medium" ? "caution" : s === "info" ? "primary" : "neutral";

/* ---------------------------------------------------------------- SegmentedTabs */
export interface SegmentItem<T extends string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  className,
  size = "md",
  ariaLabel,
  idPrefix,
  controls,
}: {
  items: SegmentItem<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
  ariaLabel: string;
  idPrefix?: string;
  /** id of the tabpanel these tabs control (only set when such an element exists) */
  controls?: string;
}) {
  const gid = useId();
  const layoutId = `seg-${idPrefix ?? gid}`;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const dir = document.documentElement.dir === "rtl" ? -1 : 1;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + dir + items.length) % items.length;
    else if (e.key === "ArrowLeft") next = (i - dir + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onChange(items[next]!.id);
      refs.current[next]?.focus();
    }
  };
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("border-border bg-muted/70 relative inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border p-1 [scrollbar-width:none]", className)}
    >
      {items.map((it, i) => {
        const active = it.id === value;
        return (
          <button
            key={it.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={idPrefix ? `${idPrefix}-tab-${it.id}` : undefined}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={controls}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(it.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors",
              size === "sm" ? "px-2.5 py-1 text-[12.5px]" : "px-3 py-1.5 text-[13.5px]",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="bg-card border-border absolute inset-0 rounded-lg border shadow-[var(--shadow-elevated)]"
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
              />
            )}
            {it.icon && <span className="relative">{it.icon}</span>}
            <span className="relative">{it.label}</span>
            {it.badge !== undefined && it.badge !== null && <span className="relative">{it.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Switch */
export function Switch({ checked, onChange, label, id, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; id?: string; className?: string }) {
  const gid = useId();
  const sid = id ?? gid;
  return (
    <label htmlFor={sid} className={cn("group flex cursor-pointer items-start justify-between gap-3", className)}>
      <span className="text-foreground text-[13.5px] leading-snug">{label}</span>
      <button
        id={sid}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-[22px] w-[38px] shrink-0 rounded-full border transition-colors",
          checked ? "bg-primary border-primary" : "bg-muted border-border",
        )}
      >
        <motion.span
          className="absolute top-[2px] size-4 rounded-full bg-white shadow-sm"
          animate={{ insetInlineStart: checked ? 18 : 2 }}
          transition={{ type: "spring", stiffness: 700, damping: 36 }}
        />
      </button>
    </label>
  );
}

/* ---------------------------------------------------------------- Drawer */
export function Drawer({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => ref.current?.focus(), 20);
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-50 bg-slate-950/20 backdrop-blur-[2px] dark:bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : undefined}
            initial={{ x: "var(--drawer-from)", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "var(--drawer-from)", opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
            className={cn(
              "border-border bg-card fixed inset-y-0 end-0 z-50 flex w-full flex-col border-s shadow-[var(--shadow-lift)] outline-none [--drawer-from:100%] rtl:[--drawer-from:-100%]",
              wide ? "max-w-[640px]" : "max-w-[520px]",
            )}
          >
            <div className="border-border flex items-start gap-3 border-b px-5 py-4">
              <div className="min-w-0 flex-1">{title}</div>
              <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg p-1.5">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- Stat */
export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <div className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{label}</div>
      <div className={cn("mt-0.5 truncate text-[17px] font-semibold tabular-nums", tone === "critical" && "text-critical", tone === "caution" && "text-caution", tone === "verified" && "text-verified")}>
        {value}
      </div>
      {hint && <div className="text-muted-foreground mt-0.5 truncate text-[12px]">{hint}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- Kbd */
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="pill-mono !px-1.5">{children}</kbd>;

/* ---------------------------------------------------------------- Button */
export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: { variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md" | "lg" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,color,box-shadow,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-9 px-3.5 text-[13.5px]",
        size === "lg" && "h-11 px-5 text-[15px]",
        variant === "primary" && "bg-primary text-primary-foreground shadow-[var(--shadow-elevated)] hover:brightness-110",
        variant === "secondary" && "border-border bg-card text-foreground border shadow-[var(--shadow-inset-hair)] hover:bg-muted",
        variant === "ghost" && "text-muted-foreground hover:text-foreground hover:bg-muted",
        className,
      )}
    >
      {children}
    </button>
  );
}
