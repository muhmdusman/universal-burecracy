"use client";

import { ShieldCheck } from "lucide-react";
import { useT } from "@/i18n/provider";

export function HeroCopy({ stats }: { stats: { sources: number; quotes: number; workflows: number } }) {
  const t = useT();
  return (
    <div className="mx-auto max-w-[920px] text-center">
      <span className="border-border bg-card/80 text-muted-foreground inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12.5px] shadow-[var(--shadow-inset-hair)] backdrop-blur">
        <ShieldCheck size={14} className="text-verified" />
        {t("hero.eyebrow")}
        <span className="pill-mono hidden sm:inline">
          {stats.quotes} quotes · {stats.sources} sources · {stats.workflows} workflows
        </span>
      </span>
      <h1 className="text-balance-safe mt-5 text-[34px] leading-[1.06] font-semibold tracking-[-0.02em] sm:text-[52px]">{t("hero.title")}</h1>
      <p className="text-muted-foreground text-balance-safe mx-auto mt-4 max-w-2xl text-[16px] leading-relaxed sm:text-[17.5px]">{t("hero.subtitle")}</p>
    </div>
  );
}
