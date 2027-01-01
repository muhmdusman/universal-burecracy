"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Languages } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { LOCALES, LOCALE_META, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const openMenu = () => {
    setFocus(Math.max(0, LOCALES.indexOf(locale)));
    setOpen(true);
  };

  const choose = (l: Locale) => {
    setLocale(l);
    setOpen(false);
    btnRef.current?.focus();
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("nav.language")}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            openMenu();
          }
        }}
        className="text-muted-foreground hover:text-foreground border-border bg-card flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-medium transition-colors"
      >
        <Languages size={15} />
        <span className="uppercase">{locale}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={menuId}
            role="menu"
            aria-label={t("nav.language")}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 600, damping: 40 }}
            className="border-border bg-popover absolute end-0 top-11 z-50 w-56 origin-top-right overflow-hidden rounded-xl border p-1 shadow-[var(--shadow-lift)] rtl:origin-top-left"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false);
                btnRef.current?.focus();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setFocus((f) => (f + 1) % LOCALES.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setFocus((f) => (f - 1 + LOCALES.length) % LOCALES.length);
              }
            }}
          >
            {LOCALES.map((l, i) => (
              <li key={l} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={l === locale}
                  ref={(el) => {
                    if (el && i === focus) el.focus();
                  }}
                  tabIndex={i === focus ? 0 : -1}
                  onClick={() => choose(l)}
                  lang={LOCALE_META[l].bcp47}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13.5px] transition-colors",
                    l === locale ? "bg-accent text-accent-foreground" : "hover:bg-muted text-foreground",
                  )}
                >
                  <span className="flex-1">{LOCALE_META[l].native}</span>
                  <span className="text-muted-foreground text-[11px]">{LOCALE_META[l].english}</span>
                  {l === locale && <Check size={14} />}
                </button>
              </li>
            ))}
            <li role="none" className="text-muted-foreground border-border mt-1 border-t px-2.5 pt-2 pb-1 text-[11px] leading-snug">
              Translations are AI-generated at build time; official quotes stay in their original language.
            </li>
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
