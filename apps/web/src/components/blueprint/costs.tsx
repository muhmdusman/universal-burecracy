"use client";

import { motion, useSpring, useTransform } from "motion/react";
import { Database, Lock, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import type { Corpus, Workflow } from "@clearpath/schemas";
import { collectCosts, formatMoney } from "@clearpath/synthesizer";
import { EvidenceList } from "@/components/evidence/evidence";
import { Card, Pill } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/provider";
import { useLocalState } from "@/lib/local-store";

function AnimatedMoney({ value, currency }: { value: number; currency: string }) {
  const { locale } = useI18n();
  const spring = useSpring(value, { stiffness: 140, damping: 22 });
  const text = useTransform(spring, (v) => formatMoney(Math.round(v), currency, locale));
  useEffect(() => spring.set(value), [spring, value]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

export function CostPanel({ workflows, corpus, storageKey, currency }: { workflows: Workflow[]; corpus: Corpus; storageKey: string; currency?: string }) {
  const { t, locale } = useI18n();
  const [qty, setQty] = useLocalState<Record<string, number>>(`${storageKey}.qty`, {});
  const summary = useMemo(() => collectCosts(workflows, qty, { preferCurrency: currency }), [workflows, qty, currency]);
  const wfTitle = new Map(workflows.map((w) => [w.id, w.title]));

  if (!summary.lines.length) return <p className="text-muted-foreground text-[13.5px]">No published costs for this plan yet.</p>;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {summary.totals.map((tot) => (
          <Card key={tot.currency} className="p-4">
            <div className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{t("costs.upfront")} · {tot.currency}</div>
            <div className="mt-1 text-[26px] leading-tight font-semibold">
              <AnimatedMoney value={tot.spentMax + tot.lockedMax} currency={tot.currency} />
            </div>
            <div className="text-muted-foreground mt-2 space-y-0.5 text-[12.5px]">
              <div className="flex justify-between gap-2"><span>{t("costs.spent")}</span><span className="text-foreground font-mono">{formatMoney(tot.spentMax, tot.currency, locale)}</span></div>
              {tot.lockedMax > 0 && (
                <div className="flex justify-between gap-2"><span className="flex items-center gap-1"><Lock size={11} /> {t("costs.locked")}</span><span className="text-foreground font-mono">{formatMoney(tot.lockedMax, tot.currency, locale)}</span></div>
              )}
              {tot.conditionalMax > 0 && (
                <div className="flex justify-between gap-2"><span>Only if needed</span><span className="font-mono">{formatMoney(tot.conditionalMax, tot.currency, locale)}</span></div>
              )}
            </div>
          </Card>
        ))}
      </div>
      <Card className="divide-border divide-y">
        {summary.lines.map((l) => {
          const key = `${l.workflowId}:${l.id}`;
          return (
            <details key={key} className="group p-3.5">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-medium">{l.label}</span>
                  <span className="text-muted-foreground block text-[11.5px]">{wfTitle.get(l.workflowId)}</span>
                </span>
                {l.locked_funds && <Pill tone="primary"><Lock size={11} /> parked</Pill>}
                {l.conditional && <Pill tone="neutral">conditional</Pill>}
                <Pill tone={l.basis === "official" ? "verified" : "caution"}>{l.basis === "official" ? t("evidence.official") : t("costs.estimate")}</Pill>
                {(l.per === "per_document" || l.per === "per_month") && (
                  <span className="flex items-center gap-1" onClick={(e) => e.preventDefault()}>
                    <button type="button" aria-label={l.per === "per_month" ? "Fewer months" : "Fewer documents"} className="border-border hover:bg-muted rounded-md border p-1" onClick={() => setQty((q) => ({ ...q, [key]: Math.max(1, l.quantity - 1) }))}>
                      <Minus size={12} />
                    </button>
                    <span className="pill-mono">×{l.quantity}{l.per === "per_month" ? " mo" : ""}</span>
                    <button type="button" aria-label={l.per === "per_month" ? "More months" : "More documents"} className="border-border hover:bg-muted rounded-md border p-1" onClick={() => setQty((q) => ({ ...q, [key]: Math.min(l.per === "per_month" ? 36 : 20, l.quantity + 1) }))}>
                      <Plus size={12} />
                    </button>
                  </span>
                )}
                <span className="w-28 text-end font-mono text-[13.5px] font-semibold tabular-nums">
                  {l.amount ? formatMoney(l.amount.max * l.quantity, l.amount.currency, locale) : t("costs.varies")}
                </span>
              </summary>
              <div className="mt-3 space-y-2">
                {l.note && <p className="text-muted-foreground text-[12.5px]">{l.note}</p>}
                {l.evidence.length > 0 && <EvidenceList evidence={l.evidence} corpus={corpus} dense />}
              </div>
            </details>
          );
        })}
      </Card>
      <Link href="/costs/" className="text-primary inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline">
        <Database size={14} /> Query every cost with SQL (DuckDB-Wasm)
      </Link>
    </div>
  );
}
