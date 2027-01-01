import type { Graph } from "./graph.ts";

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  layer: number;
  lane: string;
}

export interface LayoutEdge {
  from: string;
  to: string;
  /** SVG path ("M ... C ...") between node anchors. */
  path: string;
}

export interface Layout {
  nodes: Map<string, LayoutNode>;
  edges: LayoutEdge[];
  lanes: { id: string; y: number; height: number }[];
  width: number;
  height: number;
  layers: string[][];
}

export interface LayoutOptions {
  colWidth?: number;
  rowHeight?: number;
  laneGap?: number;
  nodeWidth?: number;
  nodeHeight?: number;
  padding?: number;
  /** Preferred lane order; unknown lanes are appended in order of first appearance. */
  laneOrder?: string[];
}

/**
 * Swim-lane layered layout:
 *  - columns = longest-path layer (every prerequisite sits strictly left of its dependents)
 *  - rows    = lanes (documents, funding, admission, visa, arrival ...)
 *  - within a lane+layer cell, nodes stack and are ordered by barycentre of their neighbours to reduce crossings.
 */
export function layoutGraph(g: Graph, opts: LayoutOptions = {}): Layout {
  const colWidth = opts.colWidth ?? 260;
  const rowHeight = opts.rowHeight ?? 92;
  const laneGap = opts.laneGap ?? 28;
  const nodeWidth = opts.nodeWidth ?? 200;
  const nodeHeight = opts.nodeHeight ?? 64;
  const padding = opts.padding ?? 40;

  const layer = new Map<string, number>();
  for (const id of g.order) {
    const deps = g.nodes.get(id)!.deps;
    layer.set(id, deps.length ? 1 + Math.max(...deps.map((d) => layer.get(d)!)) : 0);
  }
  const maxLayer = Math.max(0, ...layer.values());
  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const id of g.order) layers[layer.get(id)!]!.push(id);

  const laneIds: string[] = [];
  for (const l of opts.laneOrder ?? []) if (!laneIds.includes(l)) laneIds.push(l);
  for (const id of g.order) {
    const lane = g.nodes.get(id)!.lane;
    if (!laneIds.includes(lane)) laneIds.push(lane);
  }
  const usedLanes = laneIds.filter((l) => g.order.some((id) => g.nodes.get(id)!.lane === l));

  // cell -> ordered node ids
  const cell = new Map<string, string[]>();
  const key = (lane: string, L: number) => `${lane}|${L}`;
  for (const id of g.order) {
    const n = g.nodes.get(id)!;
    const k = key(n.lane, layer.get(id)!);
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k)!.push(id);
  }
  const laneCapacity = new Map(usedLanes.map((l) => [l, 1]));
  for (const [k, ids] of cell) {
    const lane = k.split("|")[0]!;
    laneCapacity.set(lane, Math.max(laneCapacity.get(lane)!, ids.length));
  }

  // Barycentre ordering inside cells: two sweeps (left->right, right->left).
  const pos = new Map<string, number>();
  const assign = () => {
    for (const ids of cell.values()) ids.forEach((id, i) => pos.set(id, i));
  };
  assign();
  for (let sweep = 0; sweep < 4; sweep++) {
    for (const ids of cell.values()) {
      const bc = (id: string) => {
        const nb = sweep % 2 === 0 ? g.nodes.get(id)!.deps : g.successors.get(id) ?? [];
        if (!nb.length) return pos.get(id)!;
        return nb.reduce((s, x) => s + (pos.get(x) ?? 0), 0) / nb.length;
      };
      ids.sort((a, b) => bc(a) - bc(b));
    }
    assign();
  }

  const lanes: Layout["lanes"] = [];
  let y = padding;
  const laneTop = new Map<string, number>();
  for (const l of usedLanes) {
    const h = laneCapacity.get(l)! * rowHeight;
    lanes.push({ id: l, y, height: h });
    laneTop.set(l, y);
    y += h + laneGap;
  }

  const nodes = new Map<string, LayoutNode>();
  for (const [k, ids] of cell) {
    const [lane, Ls] = k.split("|") as [string, string];
    const L = Number(Ls);
    const cap = laneCapacity.get(lane)!;
    const offset = ((cap - ids.length) * rowHeight) / 2;
    ids.forEach((id, i) => {
      nodes.set(id, {
        id,
        lane,
        layer: L,
        x: padding + L * colWidth,
        y: laneTop.get(lane)! + offset + i * rowHeight + (rowHeight - nodeHeight) / 2,
      });
    });
  }

  const edges: LayoutEdge[] = [];
  for (const n of g.nodes.values()) {
    for (const d of n.deps) {
      const a = nodes.get(d)!;
      const b = nodes.get(n.id)!;
      const x1 = a.x + nodeWidth;
      const y1 = a.y + nodeHeight / 2;
      const x2 = b.x;
      const y2 = b.y + nodeHeight / 2;
      const dx = Math.max(40, (x2 - x1) / 2);
      edges.push({ from: d, to: n.id, path: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}` });
    }
  }

  return {
    nodes,
    edges,
    lanes,
    layers,
    width: padding * 2 + maxLayer * colWidth + nodeWidth,
    height: Math.max(y - laneGap + padding, padding * 2 + nodeHeight),
  };
}
