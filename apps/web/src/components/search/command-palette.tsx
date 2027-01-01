"use client";

/**
 * Cmd+K command palette.
 * Visual language and morphing trigger adapted from Watermelon UI "command-search"
 * (https://ui.watermelon.sh/animated-components/command-search, MIT).
 * Results come from three local layers: quick actions, Orama (typo-tolerant + concept vectors) and Pagefind (WASM full text).
 */
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowRight, CornerDownLeft, FileSearch, Search, Sparkles } from "lucide-react";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";
import { usePaletteResults, type PaletteItem } from "./engine";

interface PaletteCtx {
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
}
const Ctx = createContext<PaletteCtx | null>(null);

export function useCommandPalette() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCommandPalette outside provider");
  return v;
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(() => ({ open, setOpen, toggle }), [open, toggle]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <CommandPalette />
    </Ctx.Provider>
  );
}

const sharedTransition = { type: "spring" as const, stiffness: 520, damping: 42, mass: 0.7 };

const subscribeNoop = () => () => {};
function useIsMac() {
  return useSyncExternalStore(subscribeNoop, () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), () => true);
}

export function CommandTrigger({ className }: { className?: string }) {
  const { open, setOpen } = useCommandPalette();
  const t = useT();
  const mac = useIsMac();
  return (
    <div className={cn("relative h-9 w-full max-w-64", className)}>
      {!open && (
        <motion.button
          type="button"
          layoutId="cp-shell"
          transition={sharedTransition}
          onClick={() => setOpen(true)}
          aria-label={t("nav.search")}
          aria-keyshortcuts="Meta+K Control+K"
          className="group text-muted-foreground hover:text-foreground border-border bg-card absolute inset-0 flex items-center gap-2.5 overflow-hidden rounded-xl border px-3 text-sm shadow-[var(--shadow-inset-hair)] transition-colors"
        >
          <Search size={15} className="opacity-60" />
          <span className="truncate font-medium">{t("nav.search")}</span>
          <kbd className="pill-mono ms-auto hidden !px-1.5 sm:inline">{mac ? "⌘K" : "Ctrl K"}</kbd>
        </motion.button>
      )}
    </div>
  );
}

const SECTION_ICON: Record<PaletteItem["section"], ReactNode> = {
  actions: <Sparkles size={15} />,
  results: <ArrowRight size={15} />,
  fulltext: <FileSearch size={15} />,
};

function CommandPalette() {
  const { open, setOpen } = useCommandPalette();
  const t = useT();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const listId = useId();
  const { items, loading } = usePaletteResults(query, open);

  useEffect(() => {
    if (open) {
      restoreRef.current = document.activeElement as HTMLElement | null;
      const id = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(id);
    }
    restoreRef.current?.focus?.();
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActive(0);
  }, [setOpen]);

  const run = useCallback(
    (item: PaletteItem | undefined) => {
      if (!item) return;
      close();
      if (item.action) item.action();
      else if (item.href) router.push(item.href);
    },
    [router, close],
  );

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (items.length ? (a + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[active]);
    } else if (e.key === "Tab") {
      e.preventDefault(); // keep focus inside the dialog
    }
  };

  const sections = useMemo(() => {
    const order: PaletteItem["section"][] = ["actions", "results", "fulltext"];
    return order
      .map((s) => ({ id: s, items: items.map((it, i) => ({ it, i })).filter(({ it }) => it.section === s) }))
      .filter((s) => s.items.length);
  }, [items]);

  const label = (s: PaletteItem["section"]) => (s === "actions" ? t("search.actions") : s === "results" ? t("search.results") : "Full text");

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="cp-overlay"
            className="fixed inset-0 z-[60] bg-slate-950/15 backdrop-blur-[3px] dark:bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
          />
          <div className="pointer-events-none fixed inset-x-0 top-[9vh] z-[61] flex justify-center px-3">
            <motion.div
              layoutId="cp-shell"
              transition={sharedTransition}
              role="dialog"
              aria-modal="true"
              aria-label={t("nav.search")}
              className="border-border bg-popover pointer-events-auto flex max-h-[min(560px,78vh)] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border shadow-[var(--shadow-lift)]"
              onKeyDown={onKeyDown}
            >
              <div className="border-border flex items-center gap-3 border-b px-4 py-3.5">
                <Search size={18} className="text-muted-foreground shrink-0" strokeWidth={2.4} />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  placeholder={t("search.placeholder")}
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={listId}
                  aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
                  aria-autocomplete="list"
                  className="text-foreground placeholder:text-muted-foreground/70 w-full bg-transparent text-[15px] font-medium outline-none"
                />
                {loading && <span className="skeleton-shimmer h-1.5 w-10 rounded-full" aria-hidden />}
                <kbd className="pill-mono">Esc</kbd>
              </div>
              <div id={listId} role="listbox" className="flex-1 overflow-y-auto p-1.5">
                {items.length === 0 ? (
                  <p className="text-muted-foreground py-12 text-center text-sm">{t("search.empty")}</p>
                ) : (
                  sections.map((s) => (
                    <div key={s.id} className="py-1">
                      <h3 className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">{label(s.id)}</h3>
                      {s.items.map(({ it, i }) => {
                        const isActive = i === active;
                        return (
                          <button
                            key={it.id}
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={isActive}
                            type="button"
                            onMouseMove={() => setActive(i)}
                            onClick={() => run(it)}
                            className={cn(
                              "relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-start transition-colors",
                              isActive ? "text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="cp-active"
                                className="bg-accent absolute inset-0 rounded-xl"
                                transition={{ type: "spring", stiffness: 600, damping: 45 }}
                              />
                            )}
                            <span className="relative mt-0.5 shrink-0">{it.icon ?? SECTION_ICON[it.section]}</span>
                            <span className="relative min-w-0 flex-1">
                              <span className="text-foreground block truncate text-[14px] font-medium">
                                {it.highlight ? <Highlighted text={it.title} q={query} /> : it.title}
                              </span>
                              {it.subtitle && (
                                <span className="block truncate text-[12.5px]">
                                  {it.highlight ? <Highlighted text={it.subtitle} q={query} /> : it.subtitle}
                                </span>
                              )}
                            </span>
                            {it.badge && <span className="pill-mono relative mt-0.5">{it.badge}</span>}
                            {isActive && <CornerDownLeft size={14} className="relative mt-1 shrink-0 opacity-60" />}
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
              <div className="border-border text-muted-foreground flex items-center gap-3 border-t px-4 py-2 text-[11.5px]">
                <span className="flex items-center gap-1"><kbd className="pill-mono">↑↓</kbd> navigate</span>
                <span className="flex items-center gap-1"><kbd className="pill-mono">↵</kbd> open</span>
                <span className="ms-auto">Orama + Pagefind · 100% local</span>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

function Highlighted({ text, q }: { text: string; q: string }) {
  const terms = q
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!terms.length) return <>{text}</>;
  const re = new RegExp(`(${terms.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="bg-caution-soft text-foreground rounded-[3px] px-0.5">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
