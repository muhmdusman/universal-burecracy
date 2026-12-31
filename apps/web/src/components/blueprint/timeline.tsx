"use client";

/**
 * Time-travel backward critical-path timeline.
 * Each bar spans [latest safe start, latest finish]; the faint bar behind it is the ASAP window from today.
 * Freshness windows (document max-age) are shaded on the producing step's row.
 */
import { motion } from "motion/react";
import { CalendarClock, Download, TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import type { Graph, PlanningMode, ScheduleResult } from "@clearpath/dag-engine";
import { diffDays, formatHuman, toIcs, addDays } from "@clearpath/dag-engine";
import type { Workflow } from "@clearpath/schemas";
import { Button, Pill, SegmentedTabs } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

interface Props {
  graph: Graph;
  schedule: ScheduleResult;
  workflows: Workflow[];
  today: string;
  target: string;
  mode: PlanningMode;
  onTarget: (d: string) => void;
  onMode: (m: PlanningMode) => void;
  onSelect: (id: string) => void;
  goalText: string;
  /** Official step deadlines that bind this plan (drawn as markers, exported to the calendar). */
  deadlines?: { nodeId: string; date: string; label: string }[];
}

export function Timeline({ graph, schedule, workflows, today, target, mode, onTarget, onMode, onSelect, goalText, deadlines = [] }: Props) {
  const { t, locale } = useI18n();
  const rows = useMemo(
    () =>
      graph.order
        .map((id) => ({ id, n: graph.nodes.get(id)!, s: schedule.nodes.get(id)! }))
        .sort((a, b) => (a.s.latestStart < b.s.latestStart ? -1 : a.s.latestStart > b.s.latestStart ? 1 : 0)),
    [graph, schedule],
  );
  const start = [today, schedule.startBy].sort()[0]!;
  const end = [target, schedule.projectedFinish].sort().reverse()[0]!;
  const span = Math.max(1, diffDays(end, start));
  const pct = (d: string) => `${(diffDays(d, start) / span) * 100}%`;
  const width = (a: string, b: string) => `${Math.max(0.6, (diffDays(b, a) / span) * 100)}%`;
  const runway = diffDays(schedule.startBy, today);

  // Adaptive axis: monthly ticks up to ~14 months, quarterly up to ~3 years, then yearly.
  const months = (() => {
    const step = span > 1100 ? 12 : span > 430 ? 3 : 1;
    const out: { label: string; at: string }[] = [];
    const [y, m] = start.split("-").map(Number) as [number, number];
    let yy = y;
    let mm = m + 1;
    for (let i = 0; i < 80; i++) {
      if (mm > 12) {
        mm -= 12;
        yy++;
      }
      const iso = `${yy}-${String(mm).padStart(2, "0")}-01`;
      if (iso > end) break;
      if ((mm - 1) % step === 0) {
        const showYear = step > 1 || mm === 1;
        out.push({ at: iso, label: new Intl.DateTimeFormat(locale, { month: "short", ...(showYear ? { year: "2-digit" } : {}) }).format(new Date(`${iso}T00:00:00Z`)) });
      }
      mm++;
    }
    return out;
  })();

  const exportIcs = () => {
    const wfTitle = new Map(workflows.map((w) => [w.id, w.title]));
    const events = rows
      .filter((r) => !r.s.done)
      .map((r) => ({
        uid: `${r.id}-${target}@clearpath`,
        date: r.s.latestStart,
        summary: `${r.s.critical ? "⚠ " : ""}Start: ${r.n.title}`,
        description: `${wfTitle.get(r.n.workflowId) ?? ""}\nLatest safe start for target ${target} (${mode} planning). Finish by ${r.s.latestFinish}.${r.s.dontStartBefore ? `\nDo not start before ${r.s.dontStartBefore} (document freshness).` : ""}\nGoal: ${goalText}`,
        alarmsDaysBefore: r.s.critical ? [14, 3] : [7],
        categories: ["ClearPath", r.n.lane],
      }));
    for (const d of deadlines) events.push({ uid: `deadline-${d.nodeId}@clearpath`, date: d.date, summary: `⏰ Official deadline: ${d.label}`, description: graph.nodes.get(d.nodeId)?.title ?? "", alarmsDaysBefore: [30, 7], categories: ["ClearPath", "deadline"] });
    events.push({ uid: `target-${target}@clearpath`, date: target, summary: `🎯 Target: ${goalText.slice(0, 60)}`, description: "Your ClearPath target date.", alarmsDaysBefore: [30], categories: ["ClearPath"] });
    const ics = toIcs(events, { calendarName: `ClearPath: ${goalText.slice(0, 40)}` });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `clearpath-plan-${target}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{t("timeline.target")}</span>
          <input
            type="date"
            value={target}
            min={addDays(today, 1)}
            onChange={(e) => e.target.value && onTarget(e.target.value)}
            className="border-border bg-card h-9 rounded-xl border px-3 font-mono text-[13px] tabular-nums"
          />
        </label>
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{t("timeline.mode")}</span>
          <SegmentedTabs
            ariaLabel={t("timeline.mode")}
            size="sm"
            value={mode}
            onChange={onMode}
            items={[
              { id: "safe", label: t("timeline.safe") },
              { id: "typical", label: t("timeline.typical") },
              { id: "optimistic", label: t("timeline.optimistic") },
            ]}
          />
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Pill tone={runway < 0 ? "critical" : runway < 30 ? "caution" : "verified"} mono>
            <CalendarClock size={12} />
            {t("blueprint.startBy")} {formatHuman(schedule.startBy, locale)} · {runway < 0 ? t("blueprint.behind", { n: -runway }) : t("blueprint.days", { n: runway })}
          </Pill>
          <Button variant="secondary" size="sm" onClick={exportIcs}>
            <Download size={14} /> .ics
          </Button>
        </div>
      </div>

      <div className="border-border bg-card overflow-hidden rounded-2xl border">
        <div className="overflow-x-auto">
          <div className="relative min-w-[760px]" dir="ltr">
            {/* axis */}
            <div className="border-border relative ms-[240px] h-8 border-b">
              {months.map((m) => (
                <span key={m.at} className="text-muted-foreground absolute top-2 -translate-x-1/2 font-mono text-[10.5px]" style={{ left: pct(m.at) }}>
                  {m.label}
                </span>
              ))}
            </div>
            <div className="relative">
              {/* grid lines + today + target */}
              <div className="pointer-events-none absolute inset-y-0 start-[240px] end-0">
                {months.map((m) => (
                  <span key={m.at} className="bg-border/60 absolute inset-y-0 w-px" style={{ left: pct(m.at) }} />
                ))}
                <span className="bg-primary absolute inset-y-0 w-0.5" style={{ left: pct(today) }}>
                  <span className="bg-primary text-primary-foreground absolute -top-0 left-1 rounded px-1 font-mono text-[9.5px]">today</span>
                </span>
                {deadlines.map((d) => (
                  <span key={d.nodeId} title={`${d.label} (${d.date})`} className="bg-critical absolute inset-y-0 w-0.5 opacity-80" style={{ left: pct(d.date) }}>
                    <span className="bg-critical absolute top-5 left-1 rounded px-1 font-mono text-[9.5px] whitespace-nowrap text-white">{d.label.split(" ").slice(0, 3).join(" ")}</span>
                  </span>
                ))}
                <span className="bg-verified absolute inset-y-0 w-0.5" style={{ left: pct(target) }}>
                  <span className="bg-verified absolute -top-0 right-1 rounded px-1 font-mono text-[9.5px] text-white">target</span>
                </span>
              </div>
              {rows.map((r, i) => {
                const fw = schedule.freshness.filter((f) => f.producer === r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelect(r.id)}
                    className="hover:bg-muted/60 group relative flex h-10 w-full items-center text-start"
                  >
                    <span className="flex w-[240px] shrink-0 items-center gap-2 truncate px-3 text-[12.5px]">
                      {r.s.critical && <span className="bg-primary size-1.5 shrink-0 rounded-full" />}
                      <span className={cn("truncate", r.s.done && "text-muted-foreground line-through")}>{r.n.title}</span>
                    </span>
                    <span className="relative h-full flex-1">
                      {fw.map((f) => (
                        <span
                          key={f.consumer}
                          title={`${f.docName}: obtain between ${f.obtainNotBefore} and ${f.obtainBy}`}
                          className="bg-verified/12 border-verified/40 absolute top-1.5 bottom-1.5 rounded-md border border-dashed"
                          style={{ left: pct(f.obtainNotBefore), width: width(f.obtainNotBefore, f.obtainBy) }}
                        />
                      ))}
                      <span className="bg-muted-foreground/15 absolute top-3.5 h-3 rounded-full" style={{ left: pct(r.s.earliestStart), width: width(r.s.earliestStart, r.s.earliestFinish) }} />
                      <motion.span
                        initial={{ scaleX: 0, opacity: 0 }}
                        animate={{ scaleX: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 260, damping: 30, delay: 0.05 + i * 0.025 }}
                        className={cn(
                          "absolute top-2.5 h-5 origin-left rounded-full shadow-sm",
                          r.s.done ? "bg-verified/60" : r.s.late ? "bg-critical" : r.s.critical ? "bg-[linear-gradient(90deg,var(--primary),color-mix(in_oklch,var(--primary)_70%,var(--verified)))]" : "bg-primary/45",
                        )}
                        style={{ left: pct(r.s.latestStart), width: width(r.s.latestStart, r.s.latestFinish) }}
                      />
                      <span className="text-muted-foreground absolute top-3 hidden font-mono text-[10px] group-hover:block" style={{ left: `calc(${pct(r.s.latestFinish)} + 6px)` }}>
                        {formatHuman(r.s.latestStart, locale)} → {formatHuman(r.s.latestFinish, locale)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]">
        <span className="flex items-center gap-1.5"><span className="bg-primary h-2 w-5 rounded-full" /> latest-safe window</span>
        <span className="flex items-center gap-1.5"><span className="bg-muted-foreground/20 h-2 w-5 rounded-full" /> as early as possible</span>
        <span className="flex items-center gap-1.5"><span className="border-verified/60 h-2.5 w-5 rounded border border-dashed" /> document freshness window</span>
      </div>

      <section aria-labelledby="collisions-h" className="space-y-2">
        <h3 id="collisions-h" className="flex items-center gap-2 text-[14px] font-semibold">
          <TriangleAlert size={15} className="text-caution" /> {t("timeline.collisions")}
        </h3>
        {schedule.collisions.length === 0 ? (
          <p className="text-muted-foreground text-[13px]">{t("timeline.noCollisions")}</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {schedule.collisions.map((c, i) => (
              <li key={i} className={cn("rounded-xl border p-3 text-[13px] leading-relaxed", c.severity === "critical" ? "border-critical/30 bg-critical-soft" : "border-caution/30 bg-caution-soft")}>
                <div className="mb-1 flex items-center gap-2">
                  <Pill tone={c.severity === "critical" ? "critical" : "caution"}>{c.kind.replace(/_/g, " ")}</Pill>
                  <span className="pill-mono">max age {c.maxAgeDays} d</span>
                </div>
                {c.message}
              </li>
            ))}
          </ul>
        )}
        {schedule.freshness.length > 0 && (
          <ul className="text-muted-foreground space-y-1 text-[12.5px]">
            {schedule.freshness.map((f, i) => (
              <li key={i}>
                <span className="text-foreground font-medium">{f.docName}</span>: obtain between <span className="font-mono">{formatHuman(f.obtainNotBefore, locale)}</span> and <span className="font-mono">{formatHuman(f.obtainBy, locale)}</span>.
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
