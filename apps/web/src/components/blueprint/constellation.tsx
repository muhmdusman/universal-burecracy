"use client";

/**
 * Bureaucracy Constellation: pan/zoom SVG DAG.
 *  - swim lanes (documents → admission → funding → visa …), prerequisites always left of dependents
 *  - critical path glows with an animated dash, parallel work is grouped by column
 *  - locked / ready / done states from local progress; expiry collisions ring the affected nodes
 * Controls: drag to pan, wheel / pinch / +− to zoom, arrow keys to move between nodes, Enter to open.
 */
import { motion } from "motion/react";
import { Crosshair, Lock, Minus, Plus, TriangleAlert, CheckCircle2, CircleDot } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { Graph, Layout, NodeProgress, ScheduleResult } from "@clearpath/dag-engine";
import { progressState, formatHuman } from "@clearpath/dag-engine";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

const NODE_W = 200;
const NODE_H = 64;

const LANE_LABEL: Record<string, string> = {
  documents: "Documents",
  admission: "Admission",
  funding: "Funding",
  visa: "Visa",
  evidence: "Evidence",
  dispute: "Dispute",
};

const KIND_GLYPH: Record<string, string> = {
  document: "▤",
  application: "↗",
  appointment: "◷",
  payment: "€",
  wait: "⏳",
  travel: "✈",
  registration: "✎",
  decision: "◆",
  dispute: "⚖",
};

interface Props {
  graph: Graph;
  layout: Layout;
  schedule: ScheduleResult | null;
  completed: ReadonlySet<string>;
  selected?: string | null;
  onSelect: (id: string) => void;
  className?: string;
  height?: number;
  /** Optional localised node titles keyed "workflow:step". */
  labels?: Map<string, string>;
}

export function Constellation({ graph, layout, schedule, completed, selected, onSelect, className, height = 460, labels }: Props) {
  const { locale } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 900, h: height });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; k: number } | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);

  const progress = useMemo<Map<string, NodeProgress>>(() => progressState(graph, completed), [graph, completed]);
  const critical = useMemo(() => new Set(schedule?.criticalPath ?? []), [schedule]);
  const collisionNodes = useMemo(() => {
    const m = new Map<string, "critical" | "high" | "medium">();
    for (const c of schedule?.collisions ?? []) {
      for (const id of [c.producer, c.consumer]) {
        const prev = m.get(id);
        if (!prev || (c.severity === "critical" && prev !== "critical") || (c.severity === "high" && prev === "medium")) m.set(id, c.severity);
      }
    }
    return m;
  }, [schedule]);
  const order = useMemo(() => [...layout.nodes.values()].sort((a, b) => a.x - b.x || a.y - b.y).map((n) => n.id), [layout]);

  // Fit for legibility, not completeness: never shrink node text below ~60%; wide graphs start at the
  // first column and are explored by dragging (a fade on the trailing edge signals more content).
  const fit = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const whole = Math.min(w / (layout.width + 40), h / (layout.height + 40));
    const k = Math.min(1.1, Math.max(whole, Math.min(0.78, h / (layout.height + 24), w < 640 ? 0.62 : 1)));
    const x = layout.width * k <= w ? (w - layout.width * k) / 2 : 12;
    const y = layout.height * k <= h ? (h - layout.height * k) / 2 : 8;
    setView({ k, x, y });
    setSize({ w, h });
  }, [layout]);

  useEffect(() => {
    fit();
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  // wheel zoom around the cursor (non-passive so the page does not scroll while zooming)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        setView((v) => ({ ...v, x: v.x - e.deltaX }));
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((v) => {
        const k = Math.min(2.4, Math.max(0.25, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k };
    } else {
      drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    }
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setView((v) => ({ ...v, k: Math.min(2.4, Math.max(0.25, (pinch.current!.k * d) / pinch.current!.d)) }));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) setTimeout(() => (drag.current = null), 0);
  };

  const zoom = (f: number) =>
    setView((v) => {
      const cx = size.w / 2;
      const cy = size.h / 2;
      const k = Math.min(2.4, Math.max(0.25, v.k * f));
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (["ArrowRight", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      setFocusIdx((i) => Math.min(order.length - 1, i + 1));
    } else if (["ArrowLeft", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      setFocusIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const id = order[focusIdx];
      if (id) onSelect(id);
    } else if (e.key === "+" || e.key === "=") zoom(1.2);
    else if (e.key === "-") zoom(1 / 1.2);
    else if (e.key === "0") fit();
  };
  const focused = order[focusIdx];

  const criticalEdge = (from: string, to: string) => critical.has(from) && critical.has(to);

  return (
    <div className={cn("border-border bg-card relative overflow-hidden rounded-2xl border", className)} style={{ height }}>
      <div
        ref={wrap}
        role="application"
        aria-label="Bureaucracy constellation: dependency graph. Use arrow keys to move between steps and Enter to open one."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="canvas-dots absolute inset-0 cursor-grab touch-none outline-none select-none active:cursor-grabbing"
      >
        <svg width="100%" height="100%" className="block" style={{ direction: "ltr" }}>
          <defs>
            <linearGradient id="crit-grad" x1="0" x2="1">
              <stop offset="0" stopColor="var(--primary)" />
              <stop offset="1" stopColor="var(--verified)" />
            </linearGradient>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="var(--muted-foreground)" opacity=".5" />
            </marker>
            <marker id="arrow-crit" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="var(--verified)" />
            </marker>
            <filter id="node-shadow" x="-20%" y="-20%" width="140%" height="160%">
              <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="rgb(30 41 59)" floodOpacity=".12" />
            </filter>
          </defs>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {layout.lanes.map((l, i) => (
              <g key={l.id}>
                <rect x={6} y={l.y - 10} width={layout.width - 12} height={l.height + 20} rx={18} fill={i % 2 ? "transparent" : "var(--muted)"} opacity={0.55} />
                <text x={18} y={l.y + 4} className="fill-muted-foreground" fontSize={11} fontWeight={600} letterSpacing={1.2}>
                  {(LANE_LABEL[l.id] ?? l.id).toUpperCase()}
                </text>
              </g>
            ))}
            {layout.edges.map((e, i) => {
              const crit = criticalEdge(e.from, e.to);
              const dim = selected && e.from !== selected && e.to !== selected;
              return (
                <motion.path
                  key={`${e.from}->${e.to}`}
                  d={e.path}
                  fill="none"
                  stroke={crit ? "url(#crit-grad)" : "var(--muted-foreground)"}
                  strokeOpacity={dim ? 0.15 : crit ? 1 : 0.35}
                  strokeWidth={crit ? 2.6 : 1.4}
                  strokeDasharray={crit ? "6 6" : undefined}
                  markerEnd={crit ? "url(#arrow-crit)" : "url(#arrow)"}
                  initial={crit ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                  animate={crit ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.7, delay: 0.15 + i * 0.015, ease: [0.16, 1, 0.3, 1] }}
                  className={crit ? "motion-safe:animate-dash" : undefined}
                />
              );
            })}
            {[...layout.nodes.values()].map((pos, i) => {
              const n = graph.nodes.get(pos.id)!;
              const st = progress.get(pos.id) ?? "locked";
              const s = schedule?.nodes.get(pos.id);
              const isCrit = critical.has(pos.id);
              const col = collisionNodes.get(pos.id);
              const isSel = selected === pos.id;
              const isFocus = focused === pos.id;
              return (
                <motion.g
                  key={pos.id}
                  initial={{ opacity: 0, scale: 0.86 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 380, damping: 30, delay: 0.05 + pos.layer * 0.06 + i * 0.01 }}
                  style={{ transformOrigin: `${pos.x + NODE_W / 2}px ${pos.y + NODE_H / 2}px` }}
                  onClick={() => !drag.current?.moved && onSelect(pos.id)}
                  className="cursor-pointer"
                  role="button"
                  aria-label={`${n.title}. ${st}. ${s ? `Latest safe start ${formatHuman(s.latestStart, locale)}` : ""}`}
                >
                  {(isSel || isFocus) && <rect x={pos.x - 5} y={pos.y - 5} width={NODE_W + 10} height={NODE_H + 10} rx={18} fill="none" stroke="var(--ring)" strokeWidth={2} />}
                  {col && <rect x={pos.x - 3} y={pos.y - 3} width={NODE_W + 6} height={NODE_H + 6} rx={16} fill="none" stroke={col === "critical" ? "var(--critical)" : "var(--caution)"} strokeWidth={2} strokeDasharray="4 3" />}
                  <rect
                    x={pos.x}
                    y={pos.y}
                    width={NODE_W}
                    height={NODE_H}
                    rx={14}
                    fill={st === "done" ? "var(--verified-soft)" : "var(--card)"}
                    stroke={isCrit ? "var(--primary)" : "var(--border)"}
                    strokeWidth={isCrit ? 1.6 : 1}
                    filter="url(#node-shadow)"
                    opacity={st === "locked" && !isCrit ? 0.92 : 1}
                  />
                  <rect x={pos.x} y={pos.y + 12} width={3} height={NODE_H - 24} rx={1.5} fill={isCrit ? "var(--primary)" : st === "done" ? "var(--verified)" : "var(--border)"} />
                  <foreignObject x={pos.x + 10} y={pos.y + 7} width={NODE_W - 18} height={NODE_H - 12}>
                    <div className="flex h-full flex-col justify-between" dir="auto">
                      <div className="text-foreground line-clamp-2 text-[11.5px] leading-[1.25] font-semibold">
                        <span className="text-muted-foreground me-1 font-mono text-[10px]">{KIND_GLYPH[n.kind] ?? "•"}</span>
                        {labels?.get(pos.id) ?? n.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        {st === "done" ? (
                          <span className="text-verified flex items-center gap-0.5"><CheckCircle2 size={10} /> done</span>
                        ) : st === "ready" ? (
                          <span className="text-primary flex items-center gap-0.5"><CircleDot size={10} /> ready</span>
                        ) : (
                          <span className="text-muted-foreground flex items-center gap-0.5"><Lock size={10} /> locked</span>
                        )}
                        {s && !s.done && <span className={cn("font-mono tabular-nums", s.late ? "text-critical" : "text-muted-foreground")}>{formatHuman(s.latestStart, locale)}</span>}
                        {col && <TriangleAlert size={10} className={col === "critical" ? "text-critical" : "text-caution"} />}
                        {n.optional && <span className="text-muted-foreground italic">optional</span>}
                      </div>
                    </div>
                  </foreignObject>
                </motion.g>
              );
            })}
          </g>
        </svg>
      </div>
      {layout.width * view.k + view.x > size.w + 4 && (
        <div className="pointer-events-none absolute inset-y-0 end-0 w-16 bg-gradient-to-l from-[var(--card)] to-transparent rtl:bg-gradient-to-r" />
      )}
      {layout.width * view.k > size.w && (
        <div className="no-print text-muted-foreground bg-card/90 border-border pointer-events-none absolute end-14 bottom-3 rounded-lg border px-2 py-1 text-[11px] backdrop-blur">
          drag to explore · {graph.nodes.size} steps
        </div>
      )}
      <div className="no-print absolute end-3 top-3 flex flex-col gap-1">
        <ControlButton label="Zoom in" onClick={() => zoom(1.2)}>
          <Plus size={15} />
        </ControlButton>
        <ControlButton label="Zoom out" onClick={() => zoom(1 / 1.2)}>
          <Minus size={15} />
        </ControlButton>
        <ControlButton label="Fit to view" onClick={() => fit()}>
          <Crosshair size={15} />
        </ControlButton>
      </div>
      <Legend />
    </div>
  );
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="border-border bg-card/90 text-muted-foreground hover:text-foreground flex size-8 items-center justify-center rounded-lg border shadow-[var(--shadow-elevated)] backdrop-blur">
      {children}
    </button>
  );
}

function Legend() {
  return (
    <div className="no-print bg-card/90 border-border text-muted-foreground absolute start-3 bottom-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-2.5 py-1.5 text-[11px] backdrop-blur">
      <span className="flex items-center gap-1"><span className="h-0.5 w-5 rounded bg-[linear-gradient(90deg,var(--primary),var(--verified))]" /> critical path</span>
      <span className="flex items-center gap-1"><span className="border-caution size-3 rounded border border-dashed" /> expiry risk</span>
      <span className="flex items-center gap-1"><Lock size={10} /> locked</span>
      <span className="flex items-center gap-1"><CircleDot size={10} className="text-primary" /> ready</span>
    </div>
  );
}
