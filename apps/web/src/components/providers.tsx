"use client";

import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { I18nProvider } from "@/i18n/provider";
import { CommandPaletteProvider } from "@/components/search/command-palette";
import { ServiceWorkerRegistrar } from "@/components/vault/sw-registrar";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.8 }}>
        <I18nProvider>
          <CommandPaletteProvider>
            {children}
            <ServiceWorkerRegistrar />
          </CommandPaletteProvider>
        </I18nProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
