"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, CalendarClock, ClipboardList, Coins, GitBranch, Radar, ShieldAlert, Shuffle, Waypoints } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Corpus } from "@clearpath/schemas";
import { diffDays, formatHuman, type PlanningMode } from "@clearpath/dag-engine";
import { assembleBlueprint, collectCosts, formatMoney, parseGoal, runPreflight, defaultProfile, type Blueprint } from "@clearpath/synthesizer";
import { Card, Pill, SegmentedTabs, Stat } from "@/components/ui/primitives";
import { BeamButton } from "@/components/vault/beam";
import { useI18n } from "@/i18n/provider";
import { useStepTitleMap } from "@/hooks/use-workflow-translation";
import { planKey, readLocal, useLocalSnapshot, useLocalState, writeLocal } from "@/lib/local-store";
import { encodePlan, type PlanState } from "@/lib/plan-codec";
import { ActionKit } from "./action-kit";
import { Constellation } from "./constellation";
import { ContradictionList } from "./contradictions";
import { CostPanel } from "./costs";
import { PreflightPanel } from "./preflight";
import { StepDrawer } from "./step-drawer";
import { Timeline } from "./timeline";

type Tab = "constellation" | "timeline" | "preflight" | "costs" | "contradictions" | "kit";

interface Props {
  goalText: string;
  corpus: Corpus;
  today: string;
  variant?: "hero" | "workspace";
  initialTab?: Tab;
}

export function useBlueprint(goalText: string, corpus: Corpus, today: string) {
  const key = planKey(goalText.trim().toLowerCase());
  const [target, setTarget] = useLocalState<string | null>(`${key}.target`, null);
  const [mode, setMode] = useLocalState<PlanningMode>(`${key}.mode`, "safe");
  const [doneList, setDoneList] = useLocalState<string[]>(`${key}.done`, []);
  const [prefer, setPrefer] = useLocalState<string[]>(`${key}.prefer`, []);
  const completed = useMemo(() => new Set(doneList), [doneList]);
  const goal = useMemo(() => parseGoal(goalText, today), [goalText, today]);
  const bp = useMemo<Blueprint | null>(() => {
    try {
      return assembleBlueprint(goal, corpus, { today, mode, target: target ?? undefined, completed, prefer });
    } catch (e) {
      console.error(e);
      return null;
    }
  }, [goal, corpus, today, mode, target, completed, prefer]);
  const toggleDone = (id: string) => setDoneList((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  // register the plan in the on-device index used by the offline vault
  useEffect(() => {
    if (!bp?.workflows.length) return;
    const index = readLocal<{ key: string; goal: string; updated: string }[]>("plans.index", []);
    const rest = index.filter((p) => p.key !== key);
    writeLocal("plans.index", [{ key, goal: goalText.trim(), updated: new Date().toISOString() }, ...rest].slice(0, 30));
  }, [key, goalText, bp?.workflows.length]);
  return { key, bp, goal, target, setTarget, mode, setMode, completed, toggleDone, doneList, setPrefer };
}

export function BlueprintView({ goalText, corpus, today, variant = "hero", initialTab = "constellation" }: Props) {
  const { t, locale } = useI18n();
  const { key, bp, setTarget, mode, setMode, completed, toggleDone, doneList, setPrefer } = useBlueprint(goalText, corpus, today);
  const [tab, setTab] = useState<Tab>(initialTab);
  const stepTitles = useStepTitleMap();
  const [selected, setSelected] = useState<string | null>(null);

  const packKeys = useMemo(() => (bp?.preflight ?? []).map((p) => `${key}.preflight.${p.id}`), [bp, key]);
  const snapshot = useLocalSnapshot(packKeys);
  const flags = useMemo(() => {
    if (!bp) return 0;
    const raws = snapshot.split("\u0001");
    return bp.preflight.reduce((n, p, i) => {
      let saved: Record<string, string | number | boolean> = {};
      try {
        saved = raws[i] ? JSON.parse(raws[i]!) : {};
      } catch {
        /* ignore corrupt entries */
      }
      return n + runPreflight(p, { ...defaultProfile(p), ...saved }).triggered.length;
    }, 0);
  }, [bp, snapshot]);

  if (!bp || !bp.graph || !bp.layout || !bp.schedule) return null;
  const { graph, layout, schedule, workflows } = bp;
  const runway = diffDays(schedule.startBy, today);
  const costs = collectCosts(workflows, {}, { preferCurrency: bp.currency });
  const main = costs.totals[0];
  const planState: PlanState = { v: 1, goal: goalText, target: bp.target, mode, done: doneList };

  const tabs = [
    { id: "constellation" as const, label: t("blueprint.constellation"), icon: <Waypoints size={14} /> },
    { id: "timeline" as const, label: t("blueprint.timeline"), icon: <CalendarClock size={14} /> },
    { id: "preflight" as const, label: t("blueprint.preflight"), icon: <ShieldAlert size={14} />, badge: flags ? <span className="bg-critical rounded-full px-1.5 text-[10px] text-white">{flags}</span> : undefined },
    { id: "costs" as const, label: t("blueprint.costs"), icon: <Coins size={14} /> },
    { id: "contradictions" as const, label: t("blueprint.contradictions"), icon: <Radar size={14} />, badge: bp.contradictions.length ? <span className="bg-caution rounded-full px-1.5 text-[10px] text-white">{bp.contradictions.length}</span> : undefined },
    { id: "kit" as const, label: t("blueprint.kit"), icon: <ClipboardList size={14} /> },
  ];

  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} aria-label={t("blueprint.title")} className="space-y-4">
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("blueprint.startBy")} value={formatHuman(schedule.startBy, locale)} hint={runway < 0 ? t("blueprint.behind", { n: -runway }) : t("blueprint.stat.runway", { n: runway })} tone={runway < 0 ? "critical" : runway < 30 ? "caution" : undefined} />
        <Stat label={bp.asap ? t("blueprint.stat.asap") : t("timeline.target")} value={formatHuman(bp.target, locale)} hint={bp.asap ? t("blueprint.stat.asapHint") : bp.targetIsDefault ? t("blueprint.stat.defaultIntake") : t("blueprint.stat.fromSentence")} />
        <Stat label={t("blueprint.stat.steps")} value={graph.nodes.size} hint={t("blueprint.stat.onCritical", { n: schedule.criticalPath.length })} />
        <Stat label={t("blueprint.stat.sources")} value={bp.sourceIds.length} hint={t("blueprint.stat.verbatim")} tone="verified" />
        <Stat
          label={t("costs.upfront")}
          value={main ? formatMoney(main.spentMax + main.lockedMax, main.currency, locale) : costs.unquantified.length ? t("costs.varies") : "—"}
          hint={main && main.lockedMax ? t("blueprint.stat.parked", { amount: formatMoney(main.lockedMax, main.currency, locale) }) : costs.totals.length > 1 ? `+ ${costs.totals.length - 1}` : !main && costs.unquantified.length ? t("costs.unpriced", { n: costs.unquantified.length }) : undefined}
        />
        <Stat label={t("blueprint.stat.flags")} value={flags} hint={t("blueprint.stat.contradictions", { n: bp.contradictions.length })} tone={flags ? "caution" : "verified"} />
      </Card>

      {bp.cycleNotices.map((n) => (
        <div key={n.workflowId} className="border-caution/35 bg-caution-soft rounded-xl border px-3.5 py-2.5 text-[13px]">
          <p className="font-medium">
            {n.shiftedTo
              ? t("blueprint.cycleClosedShifted", { title: n.title, cycle: n.cycleYear, date: formatHuman(n.shiftedTo, locale) })
              : t("blueprint.cycleClosed", { title: n.title, cycle: n.cycleYear })}
          </p>
          {n.evidence[0] && (
            <p className="text-muted-foreground mt-0.5 text-[12px]">
              “{n.evidence[0].quote}” · {corpus.sources.find((x) => x.id === n.evidence[0]!.source_id)?.publisher}
            </p>
          )}
        </div>
      ))}

      {!schedule.feasible && (
        <div className="border-critical/30 bg-critical-soft flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[13px]">
          <span className="text-critical font-semibold">{t("blueprint.infeasible", { mode: t(`timeline.${mode}` as "timeline.safe"), date: formatHuman(bp.target, locale), n: -schedule.minSlackDays })}</span>
          {bp.alternative ? (
            <button type="button" className="text-start underline-offset-2 hover:underline" onClick={() => setMode(bp.alternative!.mode)}>
              {t("blueprint.worksAt", { mode: t(`timeline.${bp.alternative.mode}` as "timeline.safe"), n: bp.alternative.slackDays })}
            </button>
          ) : (
            <span>{t("blueprint.laterIntake")}</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs ariaLabel={t("blueprint.title")} idPrefix="bp" controls="bp-panel" items={tabs} value={tab} onChange={setTab} />
        <div className="ms-auto flex items-center gap-2">
          <BeamButton state={planState} />
          {variant === "hero" && (
            <Link href={`/plan/#p=${encodePlan(planState)}`} className="bg-primary text-primary-foreground inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium shadow-[var(--shadow-elevated)] hover:brightness-110">
              {t("blueprint.openWorkspace")} <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
      </div>

      <div id="bp-panel" role="tabpanel" aria-labelledby={`bp-tab-${tab}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
            {tab === "constellation" && (
              <div className="space-y-3">
                <Constellation graph={graph} layout={layout} schedule={schedule} completed={completed} labels={stepTitles} selected={selected} onSelect={setSelected} height={variant === "hero" ? 440 : 600} />
                <div className="flex flex-wrap gap-2 text-[12.5px]">
                  {bp.matches.map((m) => (
                    <Pill key={m.workflow.id} tone="primary">
                      <GitBranch size={11} /> {m.workflow.title} <span className="text-muted-foreground">· {m.reasons.slice(0, 2).join(" · ")}</span>
                    </Pill>
                  ))}
                  {bp.prunedSteps.length > 0 && <Pill tone="neutral">{bp.prunedSteps.length} step(s) skipped for {bp.goal.destination?.name}</Pill>}
                  {bp.otherRoutes.map((o) => (
                    <button
                      key={o.workflow.id}
                      type="button"
                      onClick={() => setPrefer([o.workflow.id])}
                      title={t("blueprint.switchRoute")}
                      className="border-border bg-card hover:border-primary/40 hover:bg-sky-soft inline-flex items-center gap-1.5 rounded-full border border-dashed px-2 py-0.5 text-[11.5px] leading-4 font-medium"
                    >
                      <Shuffle size={11} aria-hidden /> {t("blueprint.otherRoute", { title: o.workflow.title })} <span className="text-primary">· {t("blueprint.switchRoute")}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {tab === "timeline" && (
              <Timeline graph={graph} schedule={schedule} workflows={workflows} today={today} target={bp.target} mode={mode} onTarget={setTarget} onMode={setMode} onSelect={setSelected} goalText={goalText} deadlines={bp.deadlines.filter((d) => d.applies)} />
            )}
            {tab === "preflight" && (
              <div className="space-y-6">
                {bp.preflight.map((p) => (
                  <PreflightPanel key={p.id} pack={p} corpus={corpus} storageKey={key} />
                ))}
              </div>
            )}
            {tab === "costs" && <CostPanel workflows={workflows} corpus={corpus} storageKey={key} currency={bp.currency} />}
            {tab === "contradictions" && <ContradictionList items={bp.contradictions} corpus={corpus} />}
            {tab === "kit" && <ActionKit goal={goalText} graph={graph} schedule={schedule} workflows={workflows} corpus={corpus} target={bp.target} completed={completed} currency={bp.currency} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <StepDrawer
        open={!!selected}
        onClose={() => setSelected(null)}
        nodeId={selected}
        workflows={workflows}
        corpus={corpus}
        scheduled={selected ? schedule.nodes.get(selected) : undefined}
        done={selected ? completed.has(selected) : false}
        onToggleDone={() => selected && toggleDone(selected)}
      />
    </motion.section>
  );
}
