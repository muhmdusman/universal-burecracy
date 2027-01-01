import type { Duration, StepKind, Workflow } from "@clearpath/schemas";

export interface PlanNode {
  /** Global id: "workflow-id:step-id" */
  id: string;
  workflowId: string;
  stepId: string;
  title: string;
  kind: StepKind;
  lane: string;
  duration: Duration;
  deps: string[];
  produces: string[];
  consumes: { docId: string; maxAgeDays?: number }[];
  optional: boolean;
  /** step cannot start earlier than target minus this many days */
  opensDaysBeforeTarget?: number;
  /** index of the step inside its workflow, used for stable ordering */
  ordinal: number;
}

export interface DocInfo {
  id: string;
  name: string;
  maxAgeDays?: number;
  validityDays?: number;
  workflowId: string;
}

export interface Graph {
  nodes: Map<string, PlanNode>;
  /** Topological order (Kahn), stable by workflow order then step ordinal. */
  order: string[];
  successors: Map<string, string[]>;
  docs: Map<string, DocInfo>;
  /** Edges that pointed at workflows/steps that are not part of this bundle (dropped, reported). */
  droppedEdges: { from: string; to: string; reason: string }[];
}

export class CycleError extends Error {
  readonly cycle: string[];
  constructor(cycle: string[]) {
    super(`Dependency cycle detected: ${cycle.join(" -> ")}`);
    this.name = "CycleError";
    this.cycle = cycle;
  }
}

export class DanglingDependencyError extends Error {
  readonly from: string;
  readonly to: string;
  constructor(from: string, to: string) {
    super(`Step ${from} depends on unknown step ${to}`);
    this.name = "DanglingDependencyError";
    this.from = from;
    this.to = to;
  }
}

export const globalId = (workflowId: string, stepId: string) => `${workflowId}:${stepId}`;

export function resolveDep(dep: string, workflowId: string): string {
  return dep.includes(":") ? dep : globalId(workflowId, dep);
}

export interface BuildOptions {
  /**
   * strict: unknown in-workflow deps throw. Cross-workflow deps to workflows that are not in the bundle are
   * always dropped (and reported), because bundles are assembled per user goal.
   */
  strict?: boolean;
}

/** Merge workflows into one namespaced DAG, validate references, detect cycles, return topological order. */
export function buildGraph(workflows: readonly Workflow[], opts: BuildOptions = {}): Graph {
  const strict = opts.strict ?? true;
  const nodes = new Map<string, PlanNode>();
  const docs = new Map<string, DocInfo>();
  const included = new Set(workflows.map((w) => w.id));
  const droppedEdges: Graph["droppedEdges"] = [];

  for (const wf of workflows) {
    for (const d of wf.documents) {
      // Documents are shared by id across workflows (e.g. "passport"); first definition wins,
      // but the strictest max-age requirement is kept.
      const prev = docs.get(d.id);
      if (!prev) {
        docs.set(d.id, { id: d.id, name: d.name, maxAgeDays: d.max_age_days, validityDays: d.validity_days, workflowId: wf.id });
      } else if (d.max_age_days !== undefined && (prev.maxAgeDays === undefined || d.max_age_days < prev.maxAgeDays)) {
        prev.maxAgeDays = d.max_age_days;
      }
    }
    wf.steps.forEach((s, i) => {
      const id = globalId(wf.id, s.id);
      if (nodes.has(id)) throw new Error(`Duplicate step id ${id}`);
      nodes.set(id, {
        id,
        workflowId: wf.id,
        stepId: s.id,
        title: s.title,
        kind: s.kind,
        lane: s.lane,
        duration: s.duration_days,
        deps: [],
        produces: [...s.produces],
        consumes: s.consumes.map((c) => ({ docId: c.doc_id, maxAgeDays: c.max_age_days })),
        optional: s.optional,
        opensDaysBeforeTarget: s.opens_days_before_target,
        ordinal: i,
      });
    });
  }

  // Resolve dependencies after all nodes exist.
  for (const wf of workflows) {
    for (const s of wf.steps) {
      const node = nodes.get(globalId(wf.id, s.id))!;
      for (const raw of s.depends_on) {
        const target = resolveDep(raw, wf.id);
        if (nodes.has(target)) {
          if (!node.deps.includes(target)) node.deps.push(target);
          continue;
        }
        const targetWf = target.split(":")[0]!;
        if (!included.has(targetWf)) {
          droppedEdges.push({ from: node.id, to: target, reason: "workflow not in bundle" });
          continue;
        }
        if (strict) throw new DanglingDependencyError(node.id, target);
        droppedEdges.push({ from: node.id, to: target, reason: "unknown step" });
      }
    }
  }

  const successors = new Map<string, string[]>();
  for (const id of nodes.keys()) successors.set(id, []);
  for (const n of nodes.values()) for (const d of n.deps) successors.get(d)!.push(n.id);

  const order = topoSort(nodes, successors, workflows.map((w) => w.id));
  return { nodes, order, successors, docs, droppedEdges };
}

function topoSort(nodes: Map<string, PlanNode>, successors: Map<string, string[]>, wfOrder: string[]): string[] {
  const wfRank = new Map(wfOrder.map((w, i) => [w, i]));
  const rank = (id: string) => {
    const n = nodes.get(id)!;
    return (wfRank.get(n.workflowId) ?? 0) * 10_000 + n.ordinal;
  };
  const indeg = new Map<string, number>();
  for (const n of nodes.values()) indeg.set(n.id, n.deps.length);
  const ready = [...nodes.keys()].filter((id) => indeg.get(id) === 0).sort((a, b) => rank(a) - rank(b));
  const order: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    order.push(id);
    for (const s of successors.get(id) ?? []) {
      const v = indeg.get(s)! - 1;
      indeg.set(s, v);
      if (v === 0) {
        // insert keeping rank order (small graphs; O(n) insert is fine)
        const r = rank(s);
        let i = 0;
        while (i < ready.length && rank(ready[i]!) <= r) i++;
        ready.splice(i, 0, s);
      }
    }
  }
  if (order.length !== nodes.size) throw new CycleError(findCycle(nodes));
  return order;
}

function findCycle(nodes: Map<string, PlanNode>): string[] {
  const WHITE = 0, GREY = 1, BLACK = 2;
  const color = new Map<string, number>();
  const stack: string[] = [];
  let found: string[] = [];
  const visit = (id: string): boolean => {
    color.set(id, GREY);
    stack.push(id);
    for (const d of nodes.get(id)!.deps) {
      const c = color.get(d) ?? WHITE;
      if (c === GREY) {
        found = [...stack.slice(stack.indexOf(d)), d];
        return true;
      }
      if (c === WHITE && visit(d)) return true;
    }
    stack.pop();
    color.set(id, BLACK);
    return false;
  };
  for (const id of nodes.keys()) if ((color.get(id) ?? WHITE) === WHITE && visit(id)) break;
  // deps point backwards (node -> prerequisite); reverse for a readable "A -> B" prerequisite chain
  return found.reverse();
}

/** Nodes with no successors (the goals). */
export function sinks(g: Graph): string[] {
  return g.order.filter((id) => (g.successors.get(id) ?? []).length === 0);
}

/** Nodes with no prerequisites. */
export function sources(g: Graph): string[] {
  return g.order.filter((id) => g.nodes.get(id)!.deps.length === 0);
}

/** All transitive prerequisites of a node. */
export function ancestors(g: Graph, id: string): Set<string> {
  const out = new Set<string>();
  const walk = (x: string) => {
    for (const d of g.nodes.get(x)?.deps ?? []) if (!out.has(d)) { out.add(d); walk(d); }
  };
  walk(id);
  return out;
}

/** All transitive dependents of a node. */
export function descendants(g: Graph, id: string): Set<string> {
  const out = new Set<string>();
  const walk = (x: string) => {
    for (const s of g.successors.get(x) ?? []) if (!out.has(s)) { out.add(s); walk(s); }
  };
  walk(id);
  return out;
}

export type NodeProgress = "done" | "ready" | "locked";

/** Which steps can be worked on right now given the set of completed steps. */
export function progressState(g: Graph, completed: ReadonlySet<string>): Map<string, NodeProgress> {
  const out = new Map<string, NodeProgress>();
  for (const id of g.order) {
    if (completed.has(id)) out.set(id, "done");
    else out.set(id, g.nodes.get(id)!.deps.every((d) => completed.has(d)) ? "ready" : "locked");
  }
  return out;
}
