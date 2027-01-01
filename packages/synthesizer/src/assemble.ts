import type { Contradiction, Corpus, Evidence, Opportunity, PreflightPack, RedFlagPackId, Workflow } from "@clearpath/schemas";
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
  /** Headline currency for costs: the one the destination's own workflows charge in. */
  currency?: string;
  /** Competing routes to the same outcome that were not planned (e.g. Blue Card vs job-seeker visa). */
  otherRoutes: { workflow: Workflow; insteadOf: string; reasons: string[] }[];
  /** Workflows whose application cycle for the planned intake is closed (and what the plan did about it). */
  cycleNotices: { workflowId: string; title: string; cycleYear: string; shiftedTo?: string; evidence: Evidence[] }[];
  /** Official step deadlines and whether they bind this plan's intake. */
  deadlines: { nodeId: string; date: string; label: string; cycleYear: string; applies: boolean }[];
  preflight: PreflightPack[];
  contradictions: Contradiction[];
  opportunities: Opportunity[];
  xray?: RedFlagPackId;
  letters: string[];
  prunedSteps: string[];
  sourceIds: string[];
}

// Scholarships are opt-in: only funding intents ("fully funded", "scholarship", a programme name) select them.
const INTENT_TO_CATEGORY: Partial<Record<GoalIntent, Workflow["category"][]>> = {
  scholarship: ["scholarship"],
  masters: ["admission"],
  phd: ["admission"],
  study_abroad: ["admission", "visa", "documents"],
  visa: ["visa"],
  documents: ["documents"],
  deposit_dispute: ["housing"],
  flight_claim: ["travel"],
  work: ["work"],
  post_study: ["work"],
};

const STUDY_CONTEXT: ReadonlySet<GoalIntent> = new Set<GoalIntent>(["masters", "phd", "study_abroad", "scholarship"]);

const SPECIFIC_INTENTS: ReadonlySet<GoalIntent> = new Set<GoalIntent>(["flight_claim", "deposit_dispute"]);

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

/** "study" vs "work" purpose: a student visa must never be planned for a job-seeker and vice versa. */
function goalPurpose(goal: ParsedGoal): "study" | "work" | null {
  // "stay and work after my master's": the degree is context, the goal is work
  if (goal.intents.includes("post_study")) return "work";
  const study = goal.intents.some((i) => i === "study_abroad" || i === "masters" || i === "phd" || i === "scholarship");
  if (study) return "study";
  return goal.intents.includes("work") ? "work" : null;
}
function workflowPurpose(w: Workflow): "study" | "work" | null {
  if (w.tags.includes("student") || w.category === "scholarship" || w.category === "admission") return "study";
  if (w.tags.includes("work") || w.category === "work") return "work";
  return null;
}

/** The workflow's origin/destination lists do not exclude the goal's corridor. */
function corridorFits(w: Workflow, goal: ParsedGoal): boolean {
  if (!w.destinations.includes("*") && goal.destination && !jurisdictionMatches(w.destinations, goal.destination.code)) return false;
  if (!w.origins.includes("*") && goal.origin && !jurisdictionMatches(w.origins, goal.origin.code)) return false;
  return true;
}

export function scoreWorkflow(w: Workflow, goal: ParsedGoal): WorkflowMatch | null {
  const reasons: string[] = [];
  let score = 0;
  const gp = goalPurpose(goal);
  const wp = workflowPurpose(w);
  if (gp && wp && gp !== wp) return null;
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
  const postStudy = goal.intents.includes("post_study");
  for (const intent of goal.intents) {
    // in "stay and work after my MSc" the degree words are context, not a study goal
    if (postStudy && STUDY_CONTEXT.has(intent)) continue;
    if (INTENT_TO_CATEGORY[intent]?.includes(w.category)) {
      // situation-specific intents (a delayed flight, a withheld deposit) identify the workflow on their own
      score += SPECIFIC_INTENTS.has(intent) ? 4 : 2;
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

/** The currency most cost lines use in workflows run by the destination's authorities (no FX comparisons). */
export function headlineCurrency(workflows: readonly Workflow[], destination: string | undefined): string | undefined {
  const counts = new Map<string, number>();
  for (const w of workflows) {
    if (destination && !jurisdictionMatches(w.jurisdictions, destination)) continue;
    for (const c of w.costs) if (c.amount) counts.set(c.amount.currency, (counts.get(c.amount.currency) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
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
  /** Routes the user picked among declared alternatives; they win over better-scoring rivals. */
  prefer?: string[];
}

/** Swim-lane order shared by the blueprint and the workflow pages. */
export const LANE_ORDER = ["documents", "admission", "employment", "funding", "visa", "evidence", "dispute"];

/** Goals with an academic intake get the next October; everything else is planned as soon as possible. */
export function isDeadlineGoal(goal: ParsedGoal): boolean {
  if (goal.intents.includes("post_study")) return Boolean(goal.targetDate);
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
  // Competing routes (job-seeker visa vs Blue Card): keep the one the user picked, else the best match, and
  // offer the others. Declared alternatives of a kept route are offered even when the sentence did not match them.
  const prefer = new Set([...(opts.prefer ?? []), ...(opts.include ?? [])]);
  for (const id of opts.prefer ?? []) {
    if (matches.some((m) => m.workflow.id === id) || opts.exclude?.includes(id)) continue;
    const w = corpus.workflows.find((x) => x.id === id);
    if (w && corridorFits(w, goal)) matches.push({ workflow: w, score: 0, reasons: ["route you chose"] });
  }
  const rivals = (a: Workflow, b: Workflow) => a.alternatives.includes(b.id) || b.alternatives.includes(a.id);
  const otherRoutes: Blueprint["otherRoutes"] = [];
  const kept: WorkflowMatch[] = [];
  for (const m of [...matches].sort((a, b) => Number(prefer.has(b.workflow.id)) - Number(prefer.has(a.workflow.id)) || b.score - a.score)) {
    const rival = kept.find((k) => rivals(k.workflow, m.workflow));
    if (rival) otherRoutes.push({ workflow: m.workflow, insteadOf: rival.workflow.id, reasons: m.reasons });
    else kept.push(m);
  }
  for (const k of kept) {
    for (const id of k.workflow.alternatives) {
      if (kept.some((x) => x.workflow.id === id) || otherRoutes.some((o) => o.workflow.id === id) || opts.exclude?.includes(id)) continue;
      const w = corpus.workflows.find((x) => x.id === id);
      if (w && corridorFits(w, goal)) otherRoutes.push({ workflow: w, insteadOf: k.workflow.id, reasons: [`alternative to ${k.workflow.title}`] });
    }
  }
  matches = kept;
  // Prerequisite workflows (e.g. attesting degrees before a job-seeker visa) join the bundle even when the
  // sentence alone does not score them, as long as they fit the goal's corridor and the user did not remove them.
  for (let i = 0; i < matches.length; i++) {
    const parent = matches[i]!.workflow;
    for (const id of parent.requires_workflows) {
      if (matches.some((m) => m.workflow.id === id) || opts.exclude?.includes(id)) continue;
      const w = corpus.workflows.find((x) => x.id === id);
      if (w && corridorFits(w, goal)) matches.push({ workflow: w, score: 0, reasons: [`required by ${parent.title}`] });
    }
  }

  const prunedAll: string[] = [];
  const pruned = matches.map((m) => {
    const p = pruneForDestination(m.workflow, goal.destination?.code);
    prunedAll.push(...p.pruned);
    return p.workflow;
  });
  // Order: documents -> scholarship/admission -> visa -> rest (affects stable layout only)
  const rank: Record<string, number> = { documents: 0, scholarship: 1, admission: 2, finance: 3, work: 4, visa: 5, housing: 6 };
  const workflows = dropPrunedCrossEdges(pruned, new Set(prunedAll)).sort((a, b) => (rank[a.category] ?? 9) - (rank[b.category] ?? 9));

  const xrayIntent = goal.intents.find((i) => XRAY_ROUTES[i]);
  const xray = xrayIntent ? XRAY_ROUTES[xrayIntent] : undefined;
  const ids = new Set(workflows.map((w) => w.id));
  let target = opts.target ?? defaultTarget(goal, opts.today) ?? addDays(opts.today, 365);
  const asap = !opts.target && defaultTarget(goal, opts.today) === null;
  // A closed cycle cannot be planned for. When the target came from the default intake (not from the user),
  // move it to the next intake; otherwise keep the user's date and surface the closure.
  const closedFor = (t: string) =>
    workflows.filter(
      (w) =>
        w.cycle?.status === "closed" &&
        w.cycle.intake &&
        t >= w.cycle.intake.from &&
        t <= w.cycle.intake.to &&
        (!w.cycle.status_origins || (goal.origin && jurisdictionMatches(w.cycle.status_origins, goal.origin.code))),
    );
  const cycleNotices: Blueprint["cycleNotices"] = [];
  const userChoseTarget = Boolean(opts.target || goal.targetDate);
  let closed = closedFor(target);
  if (closed.length && !userChoseTarget && !asap) {
    let shifted = target;
    for (let i = 0; i < 3 && closedFor(shifted).length; i++) shifted = `${Number(shifted.slice(0, 4)) + 1}${shifted.slice(4)}`;
    for (const w of closed) cycleNotices.push({ workflowId: w.id, title: w.title, cycleYear: w.cycle!.cycle_year ?? "", shiftedTo: shifted, evidence: w.cycle!.status_evidence ?? [] });
    target = shifted;
    closed = [];
  }
  for (const w of closed) cycleNotices.push({ workflowId: w.id, title: w.title, cycleYear: w.cycle!.cycle_year ?? "", evidence: w.cycle!.status_evidence ?? [] });
  const deadlinesFor = (t: string) =>
    workflows.flatMap((w) =>
      w.steps
        .filter((s) => s.deadline)
        .map((s) => ({ nodeId: `${w.id}:${s.id}`, date: s.deadline!.date, label: s.deadline!.label, cycleYear: s.deadline!.cycle_year, applies: t >= s.deadline!.intake.from && t <= s.deadline!.intake.to })),
    );
  const fixed = (t: string) => Object.fromEntries(deadlinesFor(t).filter((d) => d.applies).map((d) => [d.nodeId, d.date]));

  let graph: Graph | null = null;
  let layout: Layout | null = null;
  let sched: ScheduleResult | null = null;
  let alternative: { mode: PlanningMode; slackDays: number } | null = null;
  if (workflows.length) {
    graph = buildGraph(workflows, { strict: true });
    layout = layoutGraph(graph, { laneOrder: LANE_ORDER });
    sched = schedule(graph, { target, today: opts.today, mode, completed: opts.completed, fixedDeadlines: fixed(target) });
    if (asap) {
      // no deadline: the plan finishes when its longest required chain finishes
      target = sched.projectedFinish;
      sched = schedule(graph, { target, today: opts.today, mode, completed: opts.completed, fixedDeadlines: fixed(target) });
    }
    if (!sched.feasible && mode !== "optimistic") {
      for (const m of (mode === "safe" ? ["typical", "optimistic"] : ["optimistic"]) as PlanningMode[]) {
        const alt = schedule(graph, { target, today: opts.today, mode: m, completed: opts.completed, fixedDeadlines: fixed(target) });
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
      !goal.intents.includes("post_study") &&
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
    currency: headlineCurrency(workflows, goal.destination?.code) ?? headlineCurrency(workflows, undefined),
    otherRoutes,
    deadlines: deadlinesFor(target),
    cycleNotices,
    preflight: corpus.preflight.filter((p) => ids.has(p.workflow_id)),
    contradictions: corpus.contradictions.filter((c) => c.workflow_ids.some((w) => ids.has(w))),
    opportunities,
    xray,
    letters: corpus.letters.filter((l) => l.workflow_ids.some((w) => ids.has(w))).map((l) => l.id),
    prunedSteps: prunedAll,
    sourceIds: [...sourceIds],
  };
}
