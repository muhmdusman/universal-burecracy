"use client";

/**
 * Compact theme switch. Spring knob + icon swap adapted from Watermelon UI "switch-mode"
 * (https://ui.watermelon.sh/animated-components/switch-mode, MIT), resized for a header.
 */
import { motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useHydrated } from "@/hooks/use-hydrated";
import { useT } from "@/i18n/provider";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useHydrated();
  const t = useT();
  const dark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={t("nav.theme")}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="border-border bg-card relative flex h-9 w-[62px] shrink-0 items-center rounded-xl border p-1 shadow-[var(--shadow-inset-hair)]"
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 32 }}
        className="bg-muted border-border flex size-7 items-center justify-center rounded-lg border"
        style={{ marginInlineStart: dark ? "auto" : 0 }}
      >
        <motion.span key={dark ? "m" : "s"} initial={{ rotate: -45, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}>
          {dark ? <Moon size={14} /> : <Sun size={14} />}
        </motion.span>
      </motion.span>
    </button>
  );
}
