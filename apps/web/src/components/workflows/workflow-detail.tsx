"use client";

import { ExternalLink, Pause, Play, ShieldCheck, Square } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { Corpus, Workflow } from "@clearpath/schemas";
import { buildGraph, layoutGraph, schedule as runSchedule, todayIso, addDays } from "@clearpath/dag-engine";
import { formatMoney } from "@clearpath/synthesizer";
import { Constellation } from "@/components/blueprint/constellation";
import { ContradictionList } from "@/components/blueprint/contradictions";
import { RegisterSwitch, RegisterText, useRegister } from "@/components/blueprint/register-switch";
import { EvidenceList, HashPill, VerificationBadge } from "@/components/evidence/evidence";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { useSpeech } from "@/hooks/use-speech";
import { useI18n } from "@/i18n/provider";
import { useCorpus } from "@/lib/corpus-client";
import { encodePlan } from "@/lib/plan-codec";

export function WorkflowDetail({ workflowId, initial }: { workflowId: string; initial: Workflow }) {
  const { t, locale } = useI18n();
  const corpusState = useCorpus();
  const corpus = corpusState.data;
  const w = corpus?.workflows.find((x) => x.id === workflowId) ?? initial;
  const today = useSyncExternalStore(() => () => {}, () => todayIso(), () => "2026-01-01");
  const [selected, setSelected] = useState<string | null>(null);
  const [reg] = useRegister();
  const speech = useSpeech();
  const [speakingStep, setSpeakingStep] = useState<number | null>(null);

  const graphData = useMemo(() => {
    const g = buildGraph([w], { strict: true });
    const total = w.steps.reduce((n, s) => n + s.duration_days.max, 0);
    return { g, layout: layoutGraph(g, { laneOrder: ["documents", "admission", "funding", "visa", "evidence", "dispute"] }), sched: runSchedule(g, { target: addDays(today, Math.max(60, total)), today }) };
  }, [w, today]);

  const playFrom = (i: number) => {
    const s = w.steps[i];
    if (!s) {
      setSpeakingStep(null);
      return;
    }
    setSpeakingStep(i);
    document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
    const text = `${t("audio.step", { n: i + 1, total: w.steps.length })}. ${s.title}. ${reg === "official" ? s.evidence.map((e) => e.quote).join(" ") : s.text[reg]}`;
    speech.speak(text, reg === "official" ? "en" : locale, () => playFrom(i + 1));
  };

  const sources = useMemo(() => {
    const ids = [...new Set(w.steps.flatMap((s) => s.evidence.map((e) => e.source_id)))];
    return ids.map((id) => corpus?.sources.find((s) => s.id === id)).filter(Boolean) as Corpus["sources"];
  }, [w, corpus]);

  const planHref = `/plan/#p=${encodePlan({ v: 1, goal: w.example_goal ?? w.title })}`;

  return (
    <>
      <PageHeader
        eyebrow={`${w.category} · ${w.jurisdictions.join(" · ")}`}
        title={w.title}
        actions={
          <div className="flex flex-wrap gap-2">
            {w.official_portal && (
              <a href={w.official_portal.url} target="_blank" rel="noreferrer noopener" className="border-border bg-card hover:bg-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-medium">
                <ExternalLink size={14} /> {w.official_portal.name}
              </a>
            )}
            <Link href={planHref} className="bg-primary text-primary-foreground inline-flex h-9 items-center rounded-xl px-3.5 text-[13.5px] font-medium">
              Plan this
            </Link>
          </div>
        }
      >
        <span className="text-verified inline-flex items-center gap-1.5 text-[13px] font-medium">
          <ShieldCheck size={14} /> {t("evidence.lastVerified", { date: w.last_verified })}
        </span>
      </PageHeader>
      <PageBody className="space-y-8">
        <Card className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <RegisterSwitch />
            {speech.supported && (
              <div className="flex items-center gap-1.5">
                {speakingStep === null ? (
                  <Button variant="secondary" size="sm" onClick={() => playFrom(0)}>
                    <Play size={14} /> {t("audio.listen")}
                  </Button>
                ) : (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => (speech.paused ? speech.resume() : speech.pause())}>
                      {speech.paused ? <Play size={14} /> : <Pause size={14} />} {speech.paused ? t("audio.resume") : t("audio.pause")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { speech.stop(); setSpeakingStep(null); }}>
                      <Square size={14} /> {t("audio.stop")}
                    </Button>
                    <span className="pill-mono">{t("audio.step", { n: speakingStep + 1, total: w.steps.length })}</span>
                  </>
                )}
              </div>
            )}
          </div>
          {corpus && <RegisterText text={w.summary} evidence={w.steps[0]!.evidence.slice(0, 1)} corpus={corpus} />}
          {!corpus && <p className="text-[14.5px] leading-relaxed">{w.summary.standard}</p>}
          {w.disclaimer && <p className="text-muted-foreground text-[12.5px]">{w.disclaimer}</p>}
        </Card>

        <section aria-labelledby="graph-h" className="space-y-3">
          <h2 id="graph-h" className="text-[18px] font-semibold">{t("blueprint.constellation")}</h2>
          <Constellation graph={graphData.g} layout={graphData.layout} schedule={graphData.sched} completed={new Set()} selected={selected} onSelect={(id) => { setSelected(id); document.getElementById(id.split(":")[1]!)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} height={380} />
        </section>

        <section aria-labelledby="steps-h" className="space-y-3">
          <h2 id="steps-h" className="text-[18px] font-semibold">{w.steps.length} steps</h2>
          <ol className="space-y-3">
            {w.steps.map((s, i) => (
              <li key={s.id} id={s.id} className={`card-elevated scroll-mt-24 p-5 transition-shadow ${speakingStep === i ? "ring-primary ring-2" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-lg font-mono text-[12px] font-semibold">{i + 1}</span>
                  <h3 className="text-[15.5px] font-semibold">{s.title}</h3>
                  <span className="ms-auto flex flex-wrap gap-1.5">
                    <Pill tone="neutral">{s.kind}</Pill>
                    <Pill tone={s.duration_basis === "official" ? "verified" : "caution"} mono>
                      {s.duration_days.min}–{s.duration_days.max} d
                    </Pill>
                    {s.optional && <Pill tone="neutral">if applicable</Pill>}
                    {s.only_for_destinations && <Pill tone="primary">only for {s.only_for_destinations.join(", ")}</Pill>}
                    {s.not_for_destinations && <Pill tone="neutral">not for {s.not_for_destinations.join(", ")}</Pill>}
                  </span>
                </div>
                <div className="mt-3">{corpus ? <RegisterText text={s.text} evidence={s.evidence} corpus={corpus} /> : <p className="text-[14.5px] leading-relaxed">{s.text.standard}</p>}</div>
                <details className="mt-3">
                  <summary className="text-primary cursor-pointer text-[13px] font-medium">{s.evidence.length} verbatim official quote{s.evidence.length > 1 ? "s" : ""}</summary>
                  {corpus ? <EvidenceList evidence={s.evidence} corpus={corpus} className="mt-2" dense /> : (
                    <ul className="mt-2 space-y-1 text-[13px]">{s.evidence.map((e, k) => <li key={k}>“{e.quote}”</li>)}</ul>
                  )}
                </details>
              </li>
            ))}
          </ol>
        </section>

        {w.facts.length > 0 && (
          <section id="facts" aria-labelledby="facts-h" className="scroll-mt-24 space-y-3">
            <h2 id="facts-h" className="text-[18px] font-semibold">Key facts</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {w.facts.map((f) => (
                <Card key={f.id} className="p-4">
                  <div className="text-muted-foreground text-[12px]">{f.label}</div>
                  <div className="mt-1 text-[20px] font-semibold tabular-nums">
                    {typeof f.value === "number" ? f.value.toLocaleString(locale) : f.value} <span className="text-muted-foreground text-[13px] font-medium">{f.unit}</span>
                  </div>
                  {f.varies_by_cycle && <Pill tone="caution" className="mt-1">varies by cycle {f.cycle_year}</Pill>}
                  <blockquote className="text-muted-foreground mt-2 border-s-2 ps-2 text-[12px]">“{f.evidence[0]!.quote}”</blockquote>
                </Card>
              ))}
            </div>
          </section>
        )}

        {w.costs.length > 0 && (
          <section aria-labelledby="costs-h" className="space-y-3">
            <h2 id="costs-h" className="text-[18px] font-semibold">{t("blueprint.costs")}</h2>
            <Card className="divide-border divide-y">
              {w.costs.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-2 p-3.5 text-[13.5px]">
                  <span className="flex-1">{c.label}</span>
                  {c.locked_funds && <Pill tone="primary">parked</Pill>}
                  {c.conditional && <Pill tone="neutral">conditional</Pill>}
                  <span className="font-mono font-semibold">{c.amount ? formatMoney(c.amount.max, c.amount.currency, locale) : "varies"}</span>
                </div>
              ))}
            </Card>
          </section>
        )}

        {corpus && corpus.contradictions.some((c) => c.workflow_ids.includes(w.id)) && (
          <section aria-labelledby="contra-h" className="space-y-3">
            <h2 id="contra-h" className="text-[18px] font-semibold">{t("blueprint.contradictions")}</h2>
            <ContradictionList items={corpus.contradictions.filter((c) => c.workflow_ids.includes(w.id))} corpus={corpus} />
          </section>
        )}

        {corpus && (
          <section aria-labelledby="src-h" className="space-y-3">
            <h2 id="src-h" className="text-[18px] font-semibold">Sources and snapshots</h2>
            <Card className="divide-border divide-y">
              {sources.map((s) => {
                const led = corpus.ledger[s.id];
                return (
                  <div key={s.id} className="flex flex-wrap items-center gap-2 p-3.5">
                    <div className="min-w-0 flex-1">
                      <a href={s.url} target="_blank" rel="noreferrer noopener" className="hover:text-primary text-[13.5px] font-medium">
                        {s.title}
                      </a>
                      <div className="text-muted-foreground text-[12px]">{s.publisher} · {s.format.toUpperCase()}</div>
                    </div>
                    <VerificationBadge info={led} compact />
                    <span className="pill-mono">HTTP {led?.http_status}</span>
                    <span className="pill-mono">{led?.retrieved_at.slice(0, 10)}</span>
                    <HashPill hash={led?.sha256} />
                  </div>
                );
              })}
            </Card>
          </section>
        )}
      </PageBody>
    </>
  );
}
