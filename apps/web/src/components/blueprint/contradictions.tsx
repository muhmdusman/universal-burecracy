"use client";

import { ArrowLeftRight, Mail, ShieldCheck } from "lucide-react";
import type { Contradiction, Corpus } from "@clearpath/schemas";
import { HashPill, VerificationBadge } from "@/components/evidence/evidence";
import { Card, Pill, severityTone } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";

export function ContradictionCard({ c, corpus }: { c: Contradiction; corpus: Corpus }) {
  const t = useT();
  const src = new Map(corpus.sources.map((s) => [s.id, s]));
  const mailto = `mailto:${c.clarification_email.to ?? ""}?subject=${encodeURIComponent(c.clarification_email.subject)}&body=${encodeURIComponent(c.clarification_email.body)}`;
  return (
    <Card as="article" id={c.id} className="scroll-mt-24 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={severityTone(c.severity)} dot>
          {c.severity}
        </Pill>
        <Pill tone={c.status === "open" ? "caution" : "neutral"}>{c.status}</Pill>
        <span className="pill-mono">{c.attribute}</span>
        <span className="pill-mono ms-auto">checked {c.last_checked}</span>
      </div>
      <h3 className="mt-2 text-[15.5px] font-semibold">{c.topic}</h3>
      <div className="relative mt-3 grid gap-3 md:grid-cols-2">
        {c.sides.map((s, i) => {
          const so = src.get(s.source_id);
          const led = corpus.ledger[s.source_id];
          return (
            <div key={i} className="border-border bg-muted/40 flex flex-col rounded-xl border p-3.5">
              <div className="text-[22px] font-semibold tabular-nums">{s.normalized_value}</div>
              <blockquote className="border-caution/60 mt-2 flex-1 border-s-2 ps-3 text-[13px] leading-relaxed">“{s.quote}”</blockquote>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <VerificationBadge info={led} compact />
                <HashPill hash={led?.sha256} />
              </div>
              {so && (
                <a href={so.url} target="_blank" rel="noreferrer noopener" className="text-muted-foreground hover:text-primary mt-1.5 text-[12px] break-words">
                  {so.publisher} · {s.locator ?? so.title}
                </a>
              )}
            </div>
          );
        })}
        <span className="border-border bg-card text-muted-foreground absolute top-1/2 left-1/2 hidden size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border shadow-[var(--shadow-elevated)] md:flex">
          <ArrowLeftRight size={14} />
        </span>
      </div>
      <p className="text-muted-foreground mt-3 text-[13px] leading-relaxed">{c.analysis}</p>
      <div className="border-verified/30 bg-verified-soft mt-3 flex items-start gap-2 rounded-xl border p-3 text-[13px]">
        <ShieldCheck size={16} className="text-verified mt-0.5 shrink-0" />
        <div>
          <div className="text-verified font-semibold">{t("contra.stricter")}</div>
          <div className="text-foreground">{c.stricter_path}</div>
        </div>
      </div>
      <a href={mailto} className="text-primary mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline">
        <Mail size={14} /> {t("contra.email")}
      </a>
    </Card>
  );
}

export function ContradictionList({ items, corpus }: { items: Contradiction[]; corpus: Corpus }) {
  const t = useT();
  if (!items.length) return <p className="text-muted-foreground text-[13.5px]">{t("contra.none")}</p>;
  return (
    <div className="space-y-4">
      {items.map((c) => (
        <ContradictionCard key={c.id} c={c} corpus={corpus} />
      ))}
    </div>
  );
}
