import type { Contradiction, Corpus, Opportunity, PreflightPack, RedFlagPackId, Workflow } from "@clearpath/schemas";
import { addDays, buildGraph, layoutGraph, schedule, type Graph, type Layout, type PlanningMode, type ScheduleResult } from "@clearpath/dag-engine";
import { EU_CODES, type GoalIntent } from "./lexicon.ts";
import type { ParsedGoal } from "./parse.ts";

export interface WorkflowMatch {
  workflow: Workflow;
  score: number;
  reasons: string[];
}

export interface Blueprint {
  goal: ParsedGoal;
  matches: WorkflowMatch[];
  workflows: Workflow[];
  graph: Graph | null;
  layout: Layout | null;
  schedule: ScheduleResult | null;
  target: string;
  targetIsDefault: boolean;
  /** No deadline in the sentence and no intake: the plan is "as soon as possible". */
  asap: boolean;
  /** When infeasible, the first faster planning mode that still makes the target. */
  alternative: { mode: PlanningMode; slackDays: number } | null;
  preflight: PreflightPack[];
  contradictions: Contradiction[];
  opportunities: Opportunity[];
  xray?: RedFlagPackId;
  letters: string[];
  prunedSteps: string[];
  sourceIds: string[];
}

const INTENT_TO_CATEGORY: Partial<Record<GoalIntent, Workflow["category"][]>> = {
  scholarship: ["scholarship"],
  masters: ["scholarship", "admission"],
  phd: ["scholarship", "admission"],
  study_abroad: ["admission", "visa", "documents"],
  visa: ["visa"],
  documents: ["documents"],
  deposit_dispute: ["housing"],
  work: ["work", "visa"],
};

const XRAY_ROUTES: Partial<Record<GoalIntent, RedFlagPackId>> = {
  contract_audit: "freelance",
  lease_audit: "lease",
  job_offer_audit: "job_offer",
  bond_audit: "scholarship_bond",
  insurance_appeal: "insurance_denial",
  medical_bill: "medical_bill",
};

function jurisdictionMatches(list: readonly string[], code: string | undefined): boolean {
  if (list.includes("*")) return true;
  if (!code) return false;
  return list.some((j) => j === code || j.startsWith(`${code}-`) || (j === "EU" && EU_CODES.has(code)) || (j === "SCHENGEN" && EU_CODES.has(code)));
}

const wordRe = (phrase: string) => new RegExp(`(?<![\\p{L}\\p{N}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");

export function scoreWorkflow(w: Workflow, goal: ParsedGoal): WorkflowMatch | null {
  const reasons: string[] = [];
  let score = 0;
  const destOk = jurisdictionMatches(w.destinations, goal.destination?.code);
  const originOk = jurisdictionMatches(w.origins, goal.origin?.code);
  if (!w.destinations.includes("*") && goal.destination && !destOk) return null;
  if (!w.origins.includes("*") && goal.origin && !originOk) return null;
  if (!w.origins.includes("*") && !goal.origin) score -= 2; // corridor-specific but origin unknown
  if (!w.destinations.includes("*") && !goal.destination) score -= 2;

  const hits = w.intents.filter((i) => wordRe(i).test(goal.raw));
  if (hits.length) {
    score += 3 + Math.min(hits.length - 1, 3);
    reasons.push(`matches “${hits.slice(0, 3).join("”, “")}”`);
  }
  for (const intent of goal.intents) {
    if (INTENT_TO_CATEGORY[intent]?.includes(w.category)) {
      score += 2;
      reasons.push(`${intent.replace("_", " ")} → ${w.category}`);
    }
  }
  if (goal.funding === "full" && w.category === "scholarship") {
    score += 2;
    reasons.push("fully funded");
  }
  if (destOk && !w.destinations.includes("*")) {
    score += 2;
    reasons.push(`destination ${goal.destination?.name}`);
  }
  if (originOk && !w.origins.includes("*")) {
    score += 1;
    reasons.push(`from ${goal.origin?.name}`);
  }
  return score >= 4 ? { workflow: w, score, reasons: [...new Set(reasons)] } : null;
}

/** Remove destination-conditional steps and bridge their edges so the DAG stays connected. */
export function pruneForDestination(w: Workflow, destination: string | undefined): { workflow: Workflow; pruned: string[] } {
  const drop = new Set(
    w.steps
      .filter((s) => {
        if (s.only_for_destinations && !(destination && jurisdictionMatches(s.only_for_destinations, destination))) return true;
        if (s.not_for_destinations && destination && jurisdictionMatches(s.not_for_destinations, destination)) return true;
        return false;
      })
      .map((s) => s.id),
  );
  if (!drop.size) return { workflow: w, pruned: [] };
  const depsOf = new Map(w.steps.map((s) => [s.id, s.depends_on]));
  const resolve = (dep: string, seen = new Set<string>()): string[] => {
    if (dep.includes(":") || !drop.has(dep)) return [dep];
    if (seen.has(dep)) return [];
    seen.add(dep);
    return (depsOf.get(dep) ?? []).flatMap((d) => resolve(d, seen));
  };
  const steps = w.steps
    .filter((s) => !drop.has(s.id))
    .map((s) => ({ ...s, depends_on: [...new Set(s.depends_on.flatMap((d) => resolve(d)))] }));
  return { workflow: { ...w, steps }, pruned: [...drop].map((id) => `${w.id}:${id}`) };
}

/** Cross-workflow edges are written as "wf:step"; drop the ones that point at steps pruned in this bundle. */
function dropPrunedCrossEdges(ws: Workflow[], pruned: Set<string>): Workflow[] {
  return ws.map((w) => ({
    ...w,
    steps: w.steps.map((s) => ({ ...s, depends_on: s.depends_on.filter((d) => !pruned.has(d)) })),
  }));
}

export interface AssembleOptions {
  today: string;
  mode?: PlanningMode;
  target?: string;
  completed?: ReadonlySet<string>;
  /** Force-include or exclude workflows (workspace toggles). */
  include?: string[];
  exclude?: string[];
}

/** Goals with an academic intake get the next October; everything else is planned as soon as possible. */
export function isDeadlineGoal(goal: ParsedGoal): boolean {
  return Boolean(goal.targetDate) || goal.intents.some((i) => i === "masters" || i === "phd" || i === "study_abroad" || i === "scholarship");
}

export function defaultTarget(goal: ParsedGoal, today: string): string | null {
  if (goal.targetDate) return goal.targetDate;
  if (isDeadlineGoal(goal)) {
    const [y, m] = today.split("-").map(Number) as [number, number];
    return `${m <= 1 ? y : y + 1}-10-01`;
  }
  return null; // ASAP: resolved from the forward pass in assembleBlueprint
}

export function assembleBlueprint(goal: ParsedGoal, corpus: Pick<Corpus, "workflows" | "preflight" | "contradictions" | "opportunities" | "letters">, opts: AssembleOptions): Blueprint {
  const mode = opts.mode ?? "safe";
  let matches = corpus.workflows
    .map((w) => scoreWorkflow(w, goal))
    .filter((m): m is WorkflowMatch => m !== null)
    .sort((a, b) => b.score - a.score);
  if (opts.exclude?.length) matches = matches.filter((m) => !opts.exclude!.includes(m.workflow.id));
  for (const id of opts.include ?? []) {
    if (!matches.some((m) => m.workflow.id === id)) {
      const w = corpus.workflows.find((x) => x.id === id);
      if (w) matches.push({ workflow: w, score: 0, reasons: ["added manually"] });
    }
  }

  const prunedAll: string[] = [];
  const pruned = matches.map((m) => {
    const p = pruneForDestination(m.workflow, goal.destination?.code);
    prunedAll.push(...p.pruned);
    return p.workflow;
  });
  // Order: documents -> scholarship/admission -> visa -> rest (affects stable layout only)
  const rank: Record<string, number> = { documents: 0, scholarship: 1, admission: 2, finance: 3, visa: 4, housing: 5, work: 6 };
  const workflows = dropPrunedCrossEdges(pruned, new Set(prunedAll)).sort((a, b) => (rank[a.category] ?? 9) - (rank[b.category] ?? 9));

  const xrayIntent = goal.intents.find((i) => XRAY_ROUTES[i]);
  const xray = xrayIntent ? XRAY_ROUTES[xrayIntent] : undefined;
  const ids = new Set(workflows.map((w) => w.id));
  let target = opts.target ?? defaultTarget(goal, opts.today) ?? addDays(opts.today, 365);
  const asap = !opts.target && defaultTarget(goal, opts.today) === null;

  let graph: Graph | null = null;
  let layout: Layout | null = null;
  let sched: ScheduleResult | null = null;
  let alternative: { mode: PlanningMode; slackDays: number } | null = null;
  if (workflows.length) {
    graph = buildGraph(workflows, { strict: true });
    layout = layoutGraph(graph, { laneOrder: ["documents", "admission", "funding", "visa", "evidence", "dispute"] });
    sched = schedule(graph, { target, today: opts.today, mode, completed: opts.completed });
    if (asap) {
      // no deadline: the plan finishes when its longest required chain finishes
      target = sched.projectedFinish;
      sched = schedule(graph, { target, today: opts.today, mode, completed: opts.completed });
    }
    if (!sched.feasible && mode !== "optimistic") {
      for (const m of (mode === "safe" ? ["typical", "optimistic"] : ["optimistic"]) as PlanningMode[]) {
        const alt = schedule(graph, { target, today: opts.today, mode: m, completed: opts.completed });
        if (alt.feasible) {
          alternative = { mode: m, slackDays: alt.minSlackDays };
          break;
        }
      }
    }
  }

  const sourceIds = new Set<string>();
  for (const w of workflows) for (const s of w.steps) for (const e of s.evidence) sourceIds.add(e.source_id);

  const opportunities = corpus.opportunities.filter(
    (o) =>
      (goal.intents.includes("scholarship") || goal.intents.includes("masters") || goal.intents.includes("phd")) &&
      jurisdictionMatches(o.eligible_origins, goal.origin?.code ?? "*") &&
      (!goal.destination || jurisdictionMatches(o.destinations, goal.destination.code)) &&
      (!goal.level || o.levels.includes(goal.level) || o.levels.includes("any")),
  );

  return {
    goal,
    matches,
    workflows,
    graph,
    layout,
    schedule: sched,
    target,
    targetIsDefault: !opts.target && !goal.targetDate,
    asap,
    alternative,
    preflight: corpus.preflight.filter((p) => ids.has(p.workflow_id)),
    contradictions: corpus.contradictions.filter((c) => c.workflow_ids.some((w) => ids.has(w))),
    opportunities,
    xray,
    letters: corpus.letters.filter((l) => l.workflow_ids.some((w) => ids.has(w))).map((l) => l.id),
    prunedSteps: prunedAll,
    sourceIds: [...sourceIds],
  };
}
