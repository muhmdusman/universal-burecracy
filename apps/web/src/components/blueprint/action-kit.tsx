"use client";

import { Printer, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import type { Corpus, Workflow } from "@clearpath/schemas";
import type { Graph, ScheduleResult } from "@clearpath/dag-engine";
import { formatHuman } from "@clearpath/dag-engine";
import { collectCosts, formatMoney } from "@clearpath/synthesizer";
import { Button, Pill } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/provider";

function useQrSvgs(urls: string[]) {
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const key = urls.join("|");
  useEffect(() => {
    let cancelled = false;
    void import("qrcode").then(async (QR) => {
      const out: Record<string, string> = {};
      for (const u of key.split("|").filter(Boolean)) out[u] = await QR.toString(u, { type: "svg", margin: 0, width: 72, errorCorrectionLevel: "M" });
      if (!cancelled) setSvgs(out);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return svgs;
}

/** Printable, citation-first action kit: every step, date, document and cost, with QR codes to each official source. */
export function ActionKit({ goal, graph, schedule, workflows, corpus, target, completed, currency }: { goal: string; graph: Graph; schedule: ScheduleResult; workflows: Workflow[]; corpus: Corpus; target: string; completed: ReadonlySet<string>; currency?: string }) {
  const { t, locale } = useI18n();
  const srcById = new Map(corpus.sources.map((s) => [s.id, s]));
  const usedSources = [...new Set(workflows.flatMap((w) => w.steps.flatMap((s) => s.evidence.map((e) => e.source_id))))].map((id) => srcById.get(id)!).filter(Boolean);
  const qrs = useQrSvgs(usedSources.map((s) => s.url));
  const rows = graph.order.map((id) => ({ id, n: graph.nodes.get(id)!, s: schedule.nodes.get(id)! })).sort((a, b) => (a.s.latestStart < b.s.latestStart ? -1 : 1));
  const costs = collectCosts(workflows, {}, { preferCurrency: currency });
  const wfById = new Map(workflows.map((w) => [w.id, w]));

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <Button onClick={() => window.print()}>
          <Printer size={15} /> {t("blueprint.print")}
        </Button>
        <span className="text-muted-foreground text-[12.5px]">Prints a clean, dated checklist with QR codes to every official source.</span>
      </div>
      <article className="border-border bg-card rounded-2xl border p-5 print:border-0 print:p-0" id="action-kit">
        <header className="border-border flex flex-wrap items-end justify-between gap-3 border-b pb-3">
          <div>
            <div className="text-muted-foreground text-[11px] font-semibold tracking-widest uppercase">ClearPath action kit</div>
            <h3 className="mt-1 text-[18px] font-semibold">{goal}</h3>
          </div>
          <div className="text-end font-mono text-[12px]">
            <div>target {target}</div>
            <div>start by {schedule.startBy}</div>
            <div className="text-muted-foreground">generated {new Date().toISOString().slice(0, 10)}</div>
          </div>
        </header>
        <ol className="divide-border mt-2 divide-y">
          {rows.map((r, i) => {
            const step = wfById.get(r.n.workflowId)?.steps.find((s) => s.id === r.n.stepId);
            return (
              <li key={r.id} className="flex gap-3 py-2.5 break-inside-avoid">
                <span className="border-border mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border font-mono text-[10px]">{completed.has(r.id) ? "✓" : i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[13.5px] font-semibold">{r.n.title}</span>
                    {r.s.critical && <Pill tone="primary">critical</Pill>}
                  </div>
                  <div className="text-muted-foreground text-[12.5px]">{step?.text.standard}</div>
                  <div className="text-muted-foreground mt-0.5 text-[11px]">
                    sources: {[...new Set(step?.evidence.map((e) => srcById.get(e.source_id)?.publisher))].join(" · ")}
                  </div>
                </div>
                <div className="shrink-0 text-end font-mono text-[11.5px] tabular-nums">
                  <div>{formatHuman(r.s.latestStart, locale)}</div>
                  <div className="text-muted-foreground">→ {formatHuman(r.s.latestFinish, locale)}</div>
                </div>
              </li>
            );
          })}
        </ol>
        {costs.totals.length > 0 && (
          <section className="border-border mt-4 border-t pt-3 break-inside-avoid">
            <h4 className="text-[13px] font-semibold">Money</h4>
            <ul className="mt-1 grid gap-1 text-[12.5px] sm:grid-cols-2">
              {costs.lines.map((l) => (
                <li key={`${l.workflowId}:${l.id}`} className="flex justify-between gap-2">
                  <span>{l.label}{l.conditional ? " (if needed)" : ""}</span>
                  <span className="font-mono">{l.amount ? formatMoney(l.amount.max * l.quantity, l.amount.currency, locale) : "varies"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="border-border mt-4 border-t pt-3">
          <h4 className="flex items-center gap-1.5 text-[13px] font-semibold"><QrCode size={14} /> Official sources (scan to verify)</h4>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {usedSources.map((s) => (
              <li key={s.id} className="flex items-start gap-3 break-inside-avoid">
                <span className="size-[72px] shrink-0 rounded bg-white p-1 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrs[s.url] ?? "" }} aria-label={`QR code for ${s.url}`} />
                <span className="min-w-0 text-[11.5px] leading-snug">
                  <span className="block font-semibold">{s.publisher}</span>
                  <span className="block">{s.title}</span>
                  <span className="text-muted-foreground block break-all">{s.url}</span>
                  <span className="text-muted-foreground block font-mono">verified {corpus.ledger[s.id]?.retrieved_at?.slice(0, 10)} · sha256 {corpus.ledger[s.id]?.sha256?.slice(0, 12)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <p className="text-muted-foreground mt-4 text-[11px]">{t("common.notLegalAdvice")}</p>
      </article>
    </div>
  );
}
