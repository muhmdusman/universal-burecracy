"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

export interface PaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  section: "actions" | "results" | "fulltext";
  href?: string;
  action?: () => void;
  icon?: ReactNode;
  badge?: string;
  keywords?: string;
  highlight?: boolean;
}

export const QUICK_ACTIONS: PaletteItem[] = [
  { id: "a-plan", title: "Build a plan from a sentence", subtitle: "Life-Goal Synthesizer", section: "actions", href: "/", keywords: "goal plan synthesizer home start" },
  { id: "a-workflows", title: "Browse all verified workflows", section: "actions", href: "/workflows/", keywords: "workflows catalog list visa scholarship" },
  { id: "a-xray", title: "Scan a document for red flags", subtitle: "Zero-upload Document X-Ray", section: "actions", href: "/xray/", keywords: "lease contract offer bond bill scan pdf red flag" },
  { id: "a-sim", title: "Rehearse an official portal", subtitle: "Portal flight simulator", section: "actions", href: "/simulators/", keywords: "form portal simulator practice" },
  { id: "a-contra", title: "See where official sources contradict", section: "actions", href: "/contradictions/", keywords: "contradiction mismatch conflict" },
  { id: "a-costs", title: "Query hidden costs with SQL", subtitle: "DuckDB-Wasm cost engine", section: "actions", href: "/costs/", keywords: "cost fee price sql duckdb money" },
  { id: "a-letters", title: "Write an appeal or demand letter", subtitle: "Letter studio", section: "actions", href: "/letters/", keywords: "letter appeal template deposit refusal" },
  { id: "a-opps", title: "Find scholarships & exchanges", section: "actions", href: "/opportunities/", keywords: "scholarship funding grant exchange" },
  { id: "a-vault", title: "Offline vault & QR beam", section: "actions", href: "/vault/", keywords: "offline qr phone sync install" },
  { id: "a-open", title: "Open data, llms.txt & MCP server", section: "actions", href: "/open-data/", keywords: "api mcp llms parquet data download" },
];

type Searcher = (q: string) => Promise<PaletteItem[]>;

let oramaSearcher: Promise<Searcher> | null = null;
let pagefindSearcher: Promise<Searcher> | null = null;

// A failed load (offline, flaky network) is not cached: the next keystroke retries.
function loadOrama(): Promise<Searcher> {
  oramaSearcher ??= import("./orama-index")
    .then((m) => m.createOramaSearcher())
    .catch(() => {
      oramaSearcher = null;
      return async () => [];
    });
  return oramaSearcher;
}

function loadPagefind(): Promise<Searcher> {
  pagefindSearcher ??= import("./pagefind")
    .then((m) => m.createPagefindSearcher())
    .catch(() => {
      pagefindSearcher = null;
      return async () => [];
    });
  return pagefindSearcher;
}

function matchActions(q: string): PaletteItem[] {
  const s = q.trim().toLowerCase();
  if (!s) return QUICK_ACTIONS;
  const words = s.split(/\s+/);
  return QUICK_ACTIONS.filter((a) => {
    const hay = `${a.title} ${a.subtitle ?? ""} ${a.keywords ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function usePaletteResults(query: string, enabled: boolean) {
  const [remote, setRemote] = useState<PaletteItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    // warm both indexes as soon as the palette opens
    void loadOrama();
    void loadPagefind();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const id = setTimeout(async () => {
      setLoading(true);
      const [o, p] = await Promise.all([loadOrama(), loadPagefind()]);
      const [a, b] = await Promise.all([o(q).catch(() => []), p(q).catch(() => [])]);
      if (!cancelled) {
        const seen = new Set(a.map((x) => x.href));
        setRemote([...a, ...b.filter((x) => !seen.has(x.href))]);
        setLoading(false);
      }
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [query, enabled]);

  const short = query.trim().length < 2;
  const items = useMemo(
    () => [...matchActions(query).slice(0, query ? 4 : 10), ...(short ? [] : remote)],
    [query, remote, short],
  );
  return { items, loading };
}
