"use client";

import { CalendarClock, Check, ExternalLink, Gamepad2, Undo2, Volume2, Square } from "lucide-react";
import Link from "next/link";
import type { Corpus, Workflow } from "@clearpath/schemas";
import type { ScheduledNode } from "@clearpath/dag-engine";
import { formatHuman } from "@clearpath/dag-engine";
import { EvidenceList } from "@/components/evidence/evidence";
import { Button, Drawer, Pill } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/provider";
import { useSpeech } from "@/hooks/use-speech";
import { useWorkflowTranslation } from "@/hooks/use-workflow-translation";
import { RegisterSwitch, RegisterText, useRegister } from "./register-switch";

interface Props {
  open: boolean;
  onClose: () => void;
  nodeId: string | null;
  workflows: Workflow[];
  corpus: Corpus;
  scheduled?: ScheduledNode;
  done: boolean;
  onToggleDone: () => void;
}

export function StepDrawer({ open, onClose, nodeId, workflows, corpus, scheduled, done, onToggleDone }: Props) {
  const { t, locale } = useI18n();
  const [reg] = useRegister();
  const speech = useSpeech();
  const [wfId, stepId] = (nodeId ?? ":").split(":") as [string, string];
  const wf = workflows.find((w) => w.id === wfId);
  const step = wf?.steps.find((s) => s.id === stepId);
  const costs = wf?.costs.filter((c) => step?.cost_ids.includes(c.id)) ?? [];
  const tr = useWorkflowTranslation(wf?.id);
  const ts = step ? tr?.steps[step.id] : undefined;

  const speakText = step ? (reg === "official" ? step.evidence.map((e) => e.quote).join(" ") : (ts?.[reg] ?? step.text[reg])) : "";

  return (
    <Drawer
      open={open && !!step}
      onClose={() => {
        speech.stop();
        onClose();
      }}
      title={
        step && (
          <div>
            <div className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{tr?.title ?? wf?.title}</div>
            <h2 className="mt-0.5 text-[17px] leading-snug font-semibold">{ts?.title ?? step.title}</h2>
          </div>
        )
      }
    >
      {step && wf && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="neutral">{step.kind}</Pill>
            <Pill tone={step.duration_basis === "official" ? "verified" : "caution"} mono>
              {step.duration_days.min}–{step.duration_days.max} d · {step.duration_basis === "official" ? "official" : "estimate"}
            </Pill>
            {scheduled?.critical && <Pill tone="primary">{t("blueprint.critical")}</Pill>}
            {step.optional && <Pill tone="neutral">if applicable</Pill>}
          </div>
          {step.deadline && (
            <div className="border-critical/30 bg-critical-soft rounded-xl border p-3 text-[12.5px]">
              <div className="text-critical font-semibold">
                {t("blueprint.officialDeadline")}: {formatHuman(step.deadline.date, locale)} · {step.deadline.label}
              </div>
              <div className="text-muted-foreground mt-0.5">cycle {step.deadline.cycle_year}</div>
            </div>
          )}
          {scheduled && (
            <div className="border-border bg-muted/40 grid grid-cols-2 gap-3 rounded-xl border p-3 text-[12.5px]">
              <div>
                <div className="text-muted-foreground flex items-center gap-1"><CalendarClock size={12} /> {t("timeline.latestStart")}</div>
                <div className={`font-mono text-[14px] font-semibold ${scheduled.late ? "text-critical" : ""}`}>{formatHuman(scheduled.latestStart, locale)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">finish by</div>
                <div className="font-mono text-[14px] font-semibold">{formatHuman(scheduled.latestFinish, locale)}</div>
              </div>
              {scheduled.dontStartBefore && (
                <div className="col-span-2">
                  <div className="text-caution">{t("timeline.dontStartBefore")}</div>
                  <div className="font-mono font-semibold">{formatHuman(scheduled.dontStartBefore, locale)}</div>
                </div>
              )}
            </div>
          )}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <RegisterSwitch />
              {speech.supported && (
                <Button variant="ghost" size="sm" onClick={() => (speech.speaking ? speech.stop() : speech.speak(speakText, reg === "official" ? "en" : locale))}>
                  {speech.speaking ? <Square size={14} /> : <Volume2 size={14} />} {speech.speaking ? t("audio.stop") : t("audio.listen")}
                </Button>
              )}
            </div>
            <RegisterText text={step.text} evidence={step.evidence} corpus={corpus} translated={ts ? { eli15: ts.eli15, standard: ts.standard, machine: tr?.machine_translated } : undefined} />
          </div>
          <section>
            <h3 className="mb-2 text-[13px] font-semibold">{t("evidence.source")}</h3>
            <EvidenceList evidence={step.evidence} corpus={corpus} />
          </section>
          {step.duration_evidence && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold">Processing time</h3>
              <EvidenceList evidence={step.duration_evidence} corpus={corpus} dense />
            </section>
          )}
          {costs.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold">Costs</h3>
              <ul className="space-y-1.5 text-[13px]">
                {costs.map((c) => (
                  <li key={c.id} className="flex justify-between gap-3">
                    <span>{c.label}</span>
                    <span className="font-mono font-semibold">{c.amount ? `${c.amount.max.toLocaleString(locale)} ${c.amount.currency}` : "varies"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {step.tips.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold">{t("evidence.community")}</h3>
              <ul className="space-y-2">
                {step.tips.map((tip, i) => (
                  <li key={i} className="border-caution/30 bg-caution-soft rounded-xl border p-3 text-[13px]">{tip.text}</li>
                ))}
              </ul>
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant={done ? "secondary" : "primary"} onClick={onToggleDone}>
              {done ? <Undo2 size={15} /> : <Check size={15} />} {done ? "Mark not done" : "Mark done"}
            </Button>
            {step.portal && (
              <a href={step.portal.url} target="_blank" rel="noreferrer noopener" className="border-border bg-card hover:bg-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-medium">
                <ExternalLink size={14} /> {step.portal.name}
              </a>
            )}
            {step.portal?.simulator_id && (
              <Link href={`/simulators/${step.portal.simulator_id}/`} className="border-border bg-card hover:bg-muted inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13.5px] font-medium">
                <Gamepad2 size={14} /> Rehearse in simulator
              </Link>
            )}
            <Link href={`/workflows/${wf.id}/#${step.id}`} className="text-muted-foreground hover:text-foreground inline-flex h-9 items-center px-2 text-[13px]">
              Full workflow →
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
