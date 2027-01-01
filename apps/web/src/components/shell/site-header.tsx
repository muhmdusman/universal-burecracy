"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { CommandTrigger } from "@/components/search/command-palette";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages/en";
import { cn } from "@/lib/utils";
import { LocaleSwitcher } from "./locale-switcher";
import { Wordmark } from "./logo";
import { ThemeToggle } from "./theme-toggle";

const NAV: { href: string; key: MessageKey }[] = [
  { href: "/workflows/", key: "nav.workflows" },
  { href: "/xray/", key: "nav.xray" },
  { href: "/simulators/", key: "nav.simulators" },
  { href: "/contradictions/", key: "nav.contradictions" },
  { href: "/costs/", key: "nav.costs" },
  { href: "/letters/", key: "nav.letters" },
];

const MORE: { href: string; key: MessageKey }[] = [
  { href: "/opportunities/", key: "nav.opportunities" },
  { href: "/vault/", key: "nav.vault" },
  { href: "/open-data/", key: "nav.openData" },
  { href: "/about/", key: "nav.about" },
];

export function SiteHeader() {
  const t = useT();
  const pathname = usePathname();
  // the mobile menu belongs to the path it was opened on, so navigating closes it without an effect
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (fn: (o: boolean) => boolean) => setOpenOn(fn(open) ? pathname : null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href);

  return (
    <header data-pagefind-ignore className="no-print border-border/70 bg-background/80 supports-[backdrop-filter]:bg-background/65 sticky top-0 z-40 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0 rounded-lg" aria-label="ClearPath home">
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="ms-3 hidden items-center gap-0.5 lg:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href) ? "page" : undefined}
              className={cn(
                "relative rounded-lg px-2.5 py-1.5 text-[13.5px] font-medium transition-colors",
                isActive(n.href) ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {isActive(n.href) && (
                <motion.span
                  layoutId="nav-pill"
                  className="bg-card border-border absolute inset-0 rounded-lg border shadow-[var(--shadow-elevated)]"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className="relative">{t(n.key)}</span>
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <CommandTrigger className="hidden w-52 sm:block" />
          <LocaleSwitcher />
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={t("nav.menu")}
            className="border-border bg-card text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-xl border lg:hidden"
          >
            {open ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.nav
            aria-label="Mobile"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-border overflow-hidden border-t lg:hidden"
          >
            <div className="mx-auto grid max-w-[1320px] grid-cols-2 gap-1 p-3 sm:grid-cols-3">
              <CommandTrigger className="col-span-2 mb-1 sm:hidden" />
              {[...NAV, ...MORE].map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "rounded-lg px-3 py-2.5 text-sm font-medium",
                    isActive(n.href) ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-muted",
                  )}
                >
                  {t(n.key)}
                </Link>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

export { MORE as MORE_NAV };
