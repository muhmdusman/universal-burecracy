/**
 * @clearpath/redflag-engine
 * Deterministic clause scanner. Pure functions, no I/O: runs in a Web Worker in the browser, in Node for tests
 * and in the MCP server. Patterns are authored (trusted) and bounded; callers should still run scans off the
 * main thread with a timeout as defence in depth against pathological inputs.
 */
import type { Evidence, RedFlagPack, RedFlagPackId, RedFlagRule, Severity } from "@clearpath/schemas";

export interface Span {
  start: number;
  end: number;
  text: string;
}

export interface Finding {
  ruleId: string;
  pack: RedFlagPackId;
  title: string;
  severity: Severity;
  mode: "presence" | "absence";
  spans: Span[];
  explanation: string;
  pushback: string;
  basis: RedFlagRule["basis"];
  evidence: Evidence[];
  jurisdictions: string[];
}

export interface ScanResult {
  pack: RedFlagPackId;
  findings: Finding[];
  riskScore: number;
  stats: { chars: number; words: number; rulesChecked: number; rulesSkippedForJurisdiction: number };
}

const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 30, high: 18, medium: 9, low: 4, info: 0 };
const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
export const MAX_INPUT_CHARS = 400_000;

const reCache = new Map<string, RegExp>();
function compile(re: string, flags = "giu"): RegExp {
  const f = flags.includes("g") ? flags : `${flags}g`;
  const key = `${f}/${re}`;
  let r = reCache.get(key);
  if (!r) {
    r = new RegExp(re, f);
    reCache.set(key, r);
  }
  r.lastIndex = 0;
  return r;
}

/** Normalise typography so patterns match curly quotes, odd spaces and soft hyphens. */
export function prepareText(raw: string): string {
  return raw
    .slice(0, MAX_INPUT_CHARS)
    .replace(/[\u00ad\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/\r\n?/g, "\n");
}

export interface DetectedPack {
  id: RedFlagPackId;
  score: number;
}

export function detectPacks(text: string, packs: RedFlagPack[]): DetectedPack[] {
  const t = prepareText(text);
  return packs
    .map((p) => ({
      id: p.id,
      score: p.detect.reduce((n, d) => n + Math.min(5, [...t.matchAll(compile(d.re, d.flags ?? "giu"))].length), 0),
    }))
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score);
}

function jurisdictionApplies(rule: RedFlagRule, jurisdiction: string | undefined): boolean {
  if (rule.jurisdictions.includes("*") || !jurisdiction || jurisdiction === "*") return true;
  return rule.jurisdictions.some((j) => j === jurisdiction || j.startsWith(`${jurisdiction}-`) || jurisdiction.startsWith(`${j}-`));
}

function duplicateLineItems(text: string): Span[] {
  // a "line item" is a line with a 5-character procedure code (CPT/HCPCS-like) and a money amount
  const lineRe = /^.*\b([A-Z]?\d{4}[A-Z0-9]?)\b.*?\$?\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2}))\s*$/gmu;
  const seen = new Map<string, Span>();
  const dups: Span[] = [];
  for (const m of text.matchAll(lineRe)) {
    const key = `${m[1]}|${m[2]}`;
    const span = { start: m.index!, end: m.index! + m[0].length, text: m[0].trim() };
    const first = seen.get(key);
    if (first) {
      if (!dups.includes(first)) dups.push(first);
      dups.push(span);
    } else seen.set(key, span);
  }
  return dups;
}

export function scanDocument(raw: string, pack: RedFlagPack, opts: { jurisdiction?: string } = {}): ScanResult {
  const text = prepareText(raw);
  const findings: Finding[] = [];
  let skipped = 0;
  for (const rule of pack.rules) {
    if (!jurisdictionApplies(rule, opts.jurisdiction)) {
      skipped++;
      continue;
    }
    const base = {
      ruleId: rule.id,
      pack: pack.id,
      title: rule.title,
      severity: rule.severity,
      mode: rule.mode,
      explanation: rule.explanation,
      pushback: rule.pushback,
      basis: rule.basis,
      evidence: rule.evidence,
      jurisdictions: rule.jurisdictions,
    } as const;

    if (rule.special === "duplicate_line_items") {
      const spans = duplicateLineItems(text);
      if (spans.length) findings.push({ ...base, spans });
      continue;
    }

    if (rule.mode === "absence") {
      if (rule.requires.length && !rule.requires.some((p) => compile(p.re, p.flags ?? "giu").test(text))) continue;
      const present = rule.patterns.some((p) => compile(p.re, p.flags ?? "giu").test(text));
      if (!present) findings.push({ ...base, spans: [] });
      continue;
    }

    const spans: Span[] = [];
    for (const p of rule.patterns) {
      for (const m of text.matchAll(compile(p.re, p.flags ?? "giu"))) {
        if (!m[0]) continue;
        const start = m.index!;
        const end = start + m[0].length;
        if (rule.unless.length) {
          const w0 = Math.max(0, start - rule.window_chars);
          const w1 = Math.min(text.length, end + rule.window_chars);
          const windowText = text.slice(w0, w1);
          if (rule.unless.some((u) => compile(u.re, u.flags ?? "giu").test(windowText))) continue;
        }
        if (!spans.some((s) => start < s.end && end > s.start)) spans.push({ start, end, text: m[0] });
        if (spans.length >= 12) break;
      }
    }
    if (spans.length) findings.push({ ...base, spans: spans.sort((a, b) => a.start - b.start) });
  }
  // Same issue expressed by a law-backed and a general rule (different jurisdictions): keep the stronger basis.
  const rank = { law: 0, official_guidance: 1, practice_guideline: 2 } as const;
  const byTitle = new Map<string, Finding>();
  for (const f of findings) {
    const prev = byTitle.get(f.title);
    if (!prev || rank[f.basis] < rank[prev.basis]) byTitle.set(f.title, f);
  }
  findings.length = 0;
  findings.push(...byTitle.values());
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (b.spans[0] ? 0 : 1) - (a.spans[0] ? 0 : 1));
  const riskScore = Math.min(100, findings.reduce((n, f) => n + SEVERITY_WEIGHT[f.severity], 0));
  return {
    pack: pack.id,
    findings,
    riskScore,
    stats: { chars: text.length, words: text.split(/\s+/).filter(Boolean).length, rulesChecked: pack.rules.length - skipped, rulesSkippedForJurisdiction: skipped },
  };
}

/** One draft email/letter combining every pushback line, in severity order. */
export function pushbackDraft(result: ScanResult, docLabel = "the agreement"): string {
  const lines = result.findings.filter((f) => f.severity !== "info").map((f, i) => `${i + 1}. ${f.title}\n   ${f.pushback}`);
  if (!lines.length) return "";
  return [`Thank you for sending ${docLabel}. Before I sign, I'd like to agree the following changes:`, "", ...lines, "", "I'm happy to discuss any of these. Kind regards,"].join("\n");
}

export { prepareText as normalizeDocument };
