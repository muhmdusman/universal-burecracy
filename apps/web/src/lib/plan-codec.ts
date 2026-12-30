import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import type { PlanningMode } from "@clearpath/dag-engine";

/** Everything needed to reproduce a plan on another device. No server involved: it rides in the URL hash. */
export interface PlanState {
  v: 1;
  goal: string;
  target?: string;
  mode?: PlanningMode;
  done?: string[];
  profiles?: Record<string, Record<string, string | number | boolean>>;
}

export function encodePlan(p: PlanState): string {
  return compressToEncodedURIComponent(JSON.stringify(p));
}

export function decodePlan(s: string): PlanState | null {
  try {
    const raw = decompressFromEncodedURIComponent(s);
    if (!raw) return null;
    const p = JSON.parse(raw) as PlanState;
    if (p?.v !== 1 || typeof p.goal !== "string" || p.goal.length > 500) return null;
    if (p.done && !Array.isArray(p.done)) return null;
    if (p.target && !/^\d{4}-\d{2}-\d{2}$/.test(p.target)) return null;
    if (p.mode && !["safe", "typical", "optimistic"].includes(p.mode)) return null;
    return p;
  } catch {
    return null;
  }
}

export function planUrl(origin: string, p: PlanState): string {
  return `${origin}/plan/#p=${encodePlan(p)}`;
}
