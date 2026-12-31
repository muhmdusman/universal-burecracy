import { addDays, diffDays, fromDay, toDay } from "./dates.ts";
import { ancestors, type Graph, type PlanNode } from "./graph.ts";

export type PlanningMode = "optimistic" | "typical" | "safe";

export interface ScheduleOptions {
  /** Deadline every goal (sink) step must meet, e.g. semester start. ISO date. */
  target: string;
  /** "Now" for the forward pass. ISO date. */
  today: string;
  /** Which duration estimate to plan with. Default "safe": typical + 50% buffer, capped at the max. */
  mode?: PlanningMode;
  /** Extra percentage buffer on top of the chosen duration (e.g. 10 = +10%). */
  bufferPct?: number;
  /** Hard "must finish by" dates for specific nodes (e.g. a scholarship application deadline). */
  fixedDeadlines?: Record<string, string>;
  /** Steps already completed (excluded from the forward pass: they count as done today). */
  completed?: ReadonlySet<string>;
}

export interface ScheduledNode {
  id: string;
  durationDays: number;
  latestStart: string;
  latestFinish: string;
  earliestStart: string;
  earliestFinish: string;
  /** latestStart - earliestStart, in days; negative = you are already behind. */
  slackDays: number;
  critical: boolean;
  /** latestStart is before today. */
  late: boolean;
  /** Freshness rule: starting before this date risks the produced document expiring before use. */
  dontStartBefore?: string;
  done: boolean;
}

export type CollisionKind = "structural_conflict" | "asap_trap" | "tight_window" | "unordered_producer";

export interface Collision {
  kind: CollisionKind;
  docId: string;
  docName: string;
  producer: string;
  consumer: string;
  maxAgeDays: number;
  message: string;
  severity: "critical" | "high" | "medium";
}

export interface FreshnessWindow {
  docId: string;
  docName: string;
  producer: string;
  consumer: string;
  maxAgeDays: number;
  /** Earliest acceptable issue date of the document. */
  obtainNotBefore: string;
  /** Document must be in hand by this date (consumer's latest start). */
  obtainBy: string;
  /** Do not start the producing step before this date. */
  startProducerNotBefore: string;
}

export interface ScheduleResult {
  nodes: Map<string, ScheduledNode>;
  criticalPath: string[];
  feasible: boolean;
  /** min latestStart across all open steps: the last day you can begin and still make the target. */
  startBy: string;
  projectedFinish: string;
  minSlackDays: number;
  collisions: Collision[];
  freshness: FreshnessWindow[];
  /** Antichains you can work on in parallel (by forward-pass start date, open steps only). */
  parallelBatches: string[][];
}

/** Buffer applied to the typical duration in "safe" mode. Summing every step's worst case overstates
 *  the plan wildly (maxima rarely coincide), so safe = typical x 1.5, never above the step's max. */
export const SAFE_BUFFER = 1.5;

export function plannedDuration(n: Pick<PlanNode, "duration">, mode: PlanningMode, bufferPct = 0): number {
  const d = n.duration;
  const base = mode === "safe" ? Math.min(d.max, Math.max(d.min, d.typical * SAFE_BUFFER)) : mode === "typical" ? d.typical : d.min;
  return Math.ceil(base * (1 + bufferPct / 100));
}

export function schedule(g: Graph, opts: ScheduleOptions): ScheduleResult {
  const mode = opts.mode ?? "safe";
  const buffer = opts.bufferPct ?? 0;
  const completed = opts.completed ?? new Set<string>();
  const target = toDay(opts.target);
  const today = toDay(opts.today);

  const dur = new Map<string, number>();
  for (const n of g.nodes.values()) dur.set(n.id, completed.has(n.id) ? 0 : plannedDuration(n, mode, buffer));

  // Optional dead ends ("only if applicable" licences, escalations) are scheduled and shown, but they never
  // constrain their prerequisites, decide when the plan is done, or make it infeasible.
  const optionalSink = (id: string) => g.nodes.get(id)!.optional && (g.successors.get(id) ?? []).length === 0;

  // Backward pass (reverse topological): latest finish / latest start.
  const LF = new Map<string, number>();
  const LS = new Map<string, number>();
  for (let i = g.order.length - 1; i >= 0; i--) {
    const id = g.order[i]!;
    const succ = (g.successors.get(id) ?? []).filter((x) => !optionalSink(x));
    let lf = succ.length === 0 ? target : Math.min(...succ.map((s) => LS.get(s)!));
    const fixed = opts.fixedDeadlines?.[id];
    if (fixed) lf = Math.min(lf, toDay(fixed));
    LF.set(id, lf);
    LS.set(id, lf - dur.get(id)!);
  }

  // Forward pass (topological): earliest start / finish from today.
  const ES = new Map<string, number>();
  const EF = new Map<string, number>();
  for (const id of g.order) {
    const n = g.nodes.get(id)!;
    const opens = n.opensDaysBeforeTarget !== undefined ? target - n.opensDaysBeforeTarget : today;
    const es = completed.has(id) ? today : Math.max(today, opens, ...n.deps.map((d) => EF.get(d)!));
    ES.set(id, es);
    EF.set(id, es + dur.get(id)!);
  }

  const open = g.order.filter((id) => !completed.has(id));
  const binding = open.filter((id) => !optionalSink(id));
  const slack = new Map(g.order.map((id) => [id, LS.get(id)! - ES.get(id)!]));
  const minSlack = binding.length ? Math.min(...binding.map((id) => slack.get(id)!)) : 0;

  const nodes = new Map<string, ScheduledNode>();
  for (const id of g.order) {
    const done = completed.has(id);
    nodes.set(id, {
      id,
      durationDays: dur.get(id)!,
      latestStart: fromDay(LS.get(id)!),
      latestFinish: fromDay(LF.get(id)!),
      earliestStart: fromDay(ES.get(id)!),
      earliestFinish: fromDay(EF.get(id)!),
      slackDays: slack.get(id)!,
      critical: !done && !optionalSink(id) && slack.get(id)! - minSlack < 0.5,
      late: !done && LS.get(id)! < today,
      done,
    });
  }

  // Critical path: chain of min-slack nodes, following tight successors.
  const criticalPath: string[] = [];
  const crit = open.filter((id) => nodes.get(id)!.critical);
  let cur = crit.find((id) => g.nodes.get(id)!.deps.every((d) => completed.has(d) || !nodes.get(d)!.critical));
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    criticalPath.push(cur);
    const next = (g.successors.get(cur) ?? [])
      .filter((s) => nodes.get(s)!.critical)
      .sort((a, b) => LS.get(a)! - LS.get(b)!)[0];
    cur = next;
  }

  const { collisions, freshness } = analyseFreshness(g, LS, LF, ES, EF, completed);
  for (const f of freshness) {
    const n = nodes.get(f.producer);
    if (n && !n.done) {
      // keep the latest "don't start before" if a doc feeds several consumers
      if (!n.dontStartBefore || f.startProducerNotBefore > n.dontStartBefore) n.dontStartBefore = f.startProducerNotBefore;
    }
  }

  const sinkIds = g.order.filter((id) => (g.successors.get(id) ?? []).length === 0);
  const requiredSinks = sinkIds.filter((id) => !optionalSink(id));
  const projectedFinish = fromDay(Math.max(...(requiredSinks.length ? requiredSinks : sinkIds).map((id) => EF.get(id)!)));
  const startBy = fromDay(binding.length ? Math.min(...binding.map((id) => LS.get(id)!)) : today);

  // Parallel batches: group open steps by forward-pass earliest start.
  const byStart = new Map<number, string[]>();
  for (const id of open) {
    const k = ES.get(id)!;
    if (!byStart.has(k)) byStart.set(k, []);
    byStart.get(k)!.push(id);
  }
  const parallelBatches = [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([, ids]) => ids);

  return {
    nodes,
    criticalPath,
    feasible: minSlack >= 0,
    startBy,
    projectedFinish,
    minSlackDays: minSlack,
    collisions,
    freshness,
    parallelBatches,
  };
}

function analyseFreshness(
  g: Graph,
  LS: Map<string, number>,
  LF: Map<string, number>,
  ES: Map<string, number>,
  EF: Map<string, number>,
  completed: ReadonlySet<string>,
): { collisions: Collision[]; freshness: FreshnessWindow[] } {
  const collisions: Collision[] = [];
  const freshness: FreshnessWindow[] = [];
  const producersOf = new Map<string, string[]>();
  for (const n of g.nodes.values()) for (const d of n.produces) {
    if (!producersOf.has(d)) producersOf.set(d, []);
    producersOf.get(d)!.push(n.id);
  }

  for (const consumer of g.nodes.values()) {
    if (completed.has(consumer.id)) continue;
    const anc = ancestors(g, consumer.id);
    for (const c of consumer.consumes) {
      const doc = g.docs.get(c.docId);
      const maxAge = c.maxAgeDays ?? doc?.maxAgeDays;
      const docName = doc?.name ?? c.docId;
      const producers = producersOf.get(c.docId) ?? [];
      if (!producers.length || maxAge === undefined) continue;
      const ordered = producers.filter((p) => anc.has(p));
      if (!ordered.length) {
        collisions.push({
          kind: "unordered_producer",
          docId: c.docId,
          docName,
          producer: producers[0]!,
          consumer: consumer.id,
          maxAgeDays: maxAge,
          severity: "medium",
          message: `${docName} is needed for "${consumer.title}" but the step that produces it is not scheduled before it.`,
        });
        continue;
      }
      for (const pid of ordered) {
        if (completed.has(pid)) continue;
        const p = g.nodes.get(pid)!;
        const useDay = LS.get(consumer.id)!;
        const windowStart = useDay - maxAge;
        const startNotBefore = windowStart - Math.floor(p.duration.min);
        freshness.push({
          docId: c.docId,
          docName,
          producer: pid,
          consumer: consumer.id,
          maxAgeDays: maxAge,
          obtainNotBefore: fromDay(windowStart),
          obtainBy: fromDay(useDay),
          startProducerNotBefore: fromDay(startNotBefore),
        });
        // 1) Other successors force the producer to finish so early that the document is stale at use.
        if (LF.get(pid)! < windowStart) {
          collisions.push({
            kind: "structural_conflict",
            docId: c.docId,
            docName,
            producer: pid,
            consumer: consumer.id,
            maxAgeDays: maxAge,
            severity: "critical",
            message: `${docName} must be ready by ${fromDay(LF.get(pid)!)} for an earlier step, but it may be at most ${maxAge} days old on ${fromDay(useDay)} for "${consumer.title}". Plan to obtain it twice (or re-issue it).`,
          });
        }
        // 2) Rushing (ASAP) makes the document stale before the earliest possible use.
        const asapAge = ES.get(consumer.id)! - EF.get(pid)!;
        if (asapAge > maxAge) {
          collisions.push({
            kind: "asap_trap",
            docId: c.docId,
            docName,
            producer: pid,
            consumer: consumer.id,
            maxAgeDays: maxAge,
            severity: "high",
            message: `If you get ${docName} as early as possible it will be ${asapAge} days old by "${consumer.title}" (limit ${maxAge}). Start "${p.title}" on or after ${fromDay(startNotBefore)}.`,
          });
        }
        // 3) Processing-time variance is larger than the freshness window.
        const variance = p.duration.max - p.duration.min;
        if (variance > maxAge) {
          collisions.push({
            kind: "tight_window",
            docId: c.docId,
            docName,
            producer: pid,
            consumer: consumer.id,
            maxAgeDays: maxAge,
            severity: "medium",
            message: `"${p.title}" can take anywhere from ${p.duration.min} to ${p.duration.max} days, which is longer than the ${maxAge}-day validity window of ${docName}. Track it closely and keep a re-issue option.`,
          });
        }
      }
    }
  }
  return { collisions, freshness };
}

/** Days between today and the plan's start-by date (negative = behind schedule). */
export function daysOfRunway(result: ScheduleResult, today: string): number {
  return diffDays(result.startBy, today);
}

export { addDays };
