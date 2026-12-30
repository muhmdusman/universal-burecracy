import type { Condition, PreflightPack, RiskRule, Severity } from "@clearpath/schemas";

export type Profile = Record<string, string | number | boolean>;

export function evaluate(cond: Condition, profile: Profile): boolean {
  if ("all" in cond) return cond.all.every((c) => evaluate(c, profile));
  if ("any" in cond) return cond.any.some((c) => evaluate(c, profile));
  if ("not" in cond) return !evaluate(cond.not, profile);
  const v = profile[cond.var];
  switch (cond.op) {
    case "eq":
      return v === cond.value;
    case "neq":
      return v !== cond.value;
    case "lt":
      return typeof v === "number" && typeof cond.value === "number" && v < cond.value;
    case "lte":
      return typeof v === "number" && typeof cond.value === "number" && v <= cond.value;
    case "gt":
      return typeof v === "number" && typeof cond.value === "number" && v > cond.value;
    case "gte":
      return typeof v === "number" && typeof cond.value === "number" && v >= cond.value;
    case "in":
      return Array.isArray(cond.value) && cond.value.includes(v);
    case "truthy":
      return Boolean(v);
    case "falsy":
      return !v;
  }
}

/** Variables referenced by a condition (used by the compiler to validate packs). */
export function conditionVars(cond: Condition): string[] {
  if ("all" in cond) return cond.all.flatMap(conditionVars);
  if ("any" in cond) return cond.any.flatMap(conditionVars);
  if ("not" in cond) return conditionVars(cond.not);
  return [cond.var];
}

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export interface PreflightResult {
  triggered: RiskRule[];
  score: number;
  band: "clear" | "low" | "elevated" | "high" | "critical";
}

export function defaultProfile(pack: PreflightPack): Profile {
  return Object.fromEntries(pack.variables.map((v) => [v.id, v.default]));
}

export function runPreflight(pack: PreflightPack, profile: Profile): PreflightResult {
  const triggered = pack.rules
    .filter((r) => evaluate(r.when, profile))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.weight - a.weight);
  const score = Math.min(100, triggered.reduce((s, r) => s + r.weight, 0));
  const band = triggered.some((r) => r.severity === "critical")
    ? "critical"
    : score >= 50
      ? "high"
      : score >= 25
        ? "elevated"
        : score > 0
          ? "low"
          : "clear";
  return { triggered, score, band };
}
