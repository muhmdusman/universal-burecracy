#!/usr/bin/env node
/**
 * ClearPath MCP server (stdio).
 *
 * Exposes the verified civic graph to AI agents. Every tool answer carries the verbatim evidence quotes,
 * source URLs and verification dates so agents can cite instead of paraphrasing from memory.
 *
 * Data source (first match wins):
 *   CLEARPATH_CORPUS=/path/to/corpus.json   local file
 *   CLEARPATH_BASE_URL=https://your-site     fetches <base>/data/corpus.json and /data/redflags.json
 *   default                                  the repository's compiled apps/web/public/data/
 *
 * Run: node packages/mcp-server/src/index.ts   (Node >= 22.18 strips TypeScript types natively)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { Corpus, RedFlagPack } from "@clearpath/schemas";
import { todayIso } from "@clearpath/dag-engine";
import { detectPacks, scanDocument } from "@clearpath/redflag-engine";
import { assembleBlueprint, collectCosts, defaultProfile, parseGoal, runPreflight } from "@clearpath/synthesizer";

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA = join(here, "..", "..", "..", "apps", "web", "public", "data");

async function loadData(): Promise<{ corpus: Corpus; packs: RedFlagPack[] }> {
  const base = process.env.CLEARPATH_BASE_URL?.replace(/\/$/, "");
  if (base) {
    const [c, r] = await Promise.all([fetch(`${base}/data/corpus.json`).then((x) => x.json()), fetch(`${base}/data/redflags.json`).then((x) => x.json())]);
    return { corpus: c as Corpus, packs: (r as { packs: RedFlagPack[] }).packs };
  }
  const corpusPath = process.env.CLEARPATH_CORPUS ?? join(DEFAULT_DATA, "corpus.json");
  const corpus = JSON.parse(readFileSync(corpusPath, "utf8")) as Corpus;
  const packs = (JSON.parse(readFileSync(join(dirname(corpusPath), "redflags.json"), "utf8")) as { packs: RedFlagPack[] }).packs;
  return { corpus, packs };
}

const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 2) }] });

export async function createServer() {
  const { corpus, packs } = await loadData();
  const sourceById = new Map(corpus.sources.map((s) => [s.id, s]));
  const cite = (sourceId: string) => {
    const s = sourceById.get(sourceId);
    const l = corpus.ledger[sourceId];
    return s ? { url: s.url, publisher: s.publisher, title: s.title, verification: l?.verification_status, retrieved_at: l?.retrieved_at, sha256: l?.sha256 } : { source_id: sourceId };
  };

  const server = new McpServer(
    { name: "clearpath", version: corpus.version },
    { instructions: "Verified civic workflows. Quote evidence verbatim with its URL; community tips are anecdotal; this is information, not legal advice." },
  );

  server.registerTool(
    "search",
    {
      title: "Search the civic graph",
      description: "Keyword search over workflows, steps and facts. Returns ids to use with get_workflow.",
      inputSchema: { query: z.string().min(2).max(200), limit: z.number().int().min(1).max(25).optional() },
    },
    async ({ query, limit }) => {
      const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
      const scored: { score: number; item: Record<string, unknown> }[] = [];
      const score = (text: string) => terms.reduce((n, t) => n + (text.toLowerCase().includes(t) ? 1 : 0), 0);
      for (const w of corpus.workflows) {
        const s = score(`${w.title} ${w.summary.standard} ${w.intents.join(" ")}`);
        if (s) scored.push({ score: s + 1, item: { type: "workflow", id: w.id, title: w.title, jurisdictions: w.jurisdictions, last_verified: w.last_verified } });
        for (const st of w.steps) {
          const s2 = score(`${st.title} ${st.text.standard} ${st.evidence.map((e) => e.quote).join(" ")}`);
          if (s2) scored.push({ score: s2, item: { type: "step", workflow_id: w.id, id: st.id, title: st.title, evidence: st.evidence.map((e) => ({ quote: e.quote, ...cite(e.source_id) })) } });
        }
        for (const f of w.facts) {
          const s3 = score(`${f.label} ${f.evidence.map((e) => e.quote).join(" ")}`);
          if (s3) scored.push({ score: s3 + 0.5, item: { type: "fact", workflow_id: w.id, id: f.id, label: f.label, value: f.value, unit: f.unit, evidence: f.evidence.map((e) => ({ quote: e.quote, ...cite(e.source_id) })) } });
        }
      }
      return json(scored.sort((a, b) => b.score - a.score).slice(0, limit ?? 8).map((x) => x.item));
    },
  );

  server.registerTool(
    "get_workflow",
    {
      title: "Get a workflow",
      description: "Full workflow: steps (plain + standard text), durations, documents, costs, facts and verbatim evidence with source URLs.",
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const w = corpus.workflows.find((x) => x.id === id);
      if (!w) return json({ error: `unknown workflow ${id}`, available: corpus.workflows.map((x) => x.id) });
      return json({ ...w, steps: w.steps.map((s) => ({ ...s, evidence: s.evidence.map((e) => ({ quote: e.quote, ...cite(e.source_id) })) })) });
    },
  );

  server.registerTool(
    "plan",
    {
      title: "Plan a goal",
      description: "Turn a sentence (e.g. 'Pakistani CS undergrad -> fully funded master's in Germany, start Oct 2027') into a dated plan: workflows, latest safe start per step, critical path, document-expiry collisions, costs.",
      inputSchema: {
        goal: z.string().min(5).max(400),
        today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        target: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        mode: z.enum(["safe", "typical", "optimistic"]).optional(),
      },
    },
    async ({ goal, today, target, mode }) => {
      const t = today ?? todayIso();
      const parsed = parseGoal(goal, t);
      const bp = assembleBlueprint(parsed, corpus, { today: t, target, mode });
      if (!bp.schedule || !bp.graph) return json({ parsed, workflows: [], xray_pack: bp.xray ?? null, note: bp.xray ? "Use scan_document with this pack." : "No verified workflow matches yet." });
      const steps = bp.graph.order.map((id) => {
        const n = bp.graph!.nodes.get(id)!;
        const s = bp.schedule!.nodes.get(id)!;
        return { id, title: n.title, latest_start: s.latestStart, latest_finish: s.latestFinish, critical: s.critical, late: s.late, dont_start_before: s.dontStartBefore };
      });
      return json({
        parsed: { origin: parsed.origin, destination: parsed.destination, intents: parsed.intents, target: bp.target },
        workflows: bp.workflows.map((w) => ({ id: w.id, title: w.title })),
        feasible: bp.schedule.feasible,
        start_by: bp.schedule.startBy,
        faster_mode_that_works: bp.alternative,
        critical_path: bp.schedule.criticalPath,
        collisions: bp.schedule.collisions,
        steps,
        costs: collectCosts(bp.workflows, {}, { preferCurrency: bp.currency }).totals,
        contradictions: bp.contradictions.map((c) => ({ id: c.id, topic: c.topic, stricter_path: c.stricter_path })),
      });
    },
  );

  server.registerTool(
    "preflight",
    {
      title: "Run a pre-flight rejection check",
      description: "Evaluate deterministic rejection-risk rules for a workflow given profile answers. Call without profile to get the variables.",
      inputSchema: { workflow_id: z.string(), profile: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional() },
    },
    async ({ workflow_id, profile }) => {
      const pack = corpus.preflight.find((p) => p.workflow_id === workflow_id);
      if (!pack) return json({ error: `no pre-flight pack for ${workflow_id}`, available: corpus.preflight.map((p) => p.workflow_id) });
      if (!profile) return json({ variables: pack.variables });
      const r = runPreflight(pack, { ...defaultProfile(pack), ...profile });
      return json({ band: r.band, score: r.score, flags: r.triggered.map((x) => ({ id: x.id, severity: x.severity, title: x.title, remediation: x.remediation, evidence: x.evidence.map((e) => ({ quote: e.quote, ...cite(e.source_id) })) })) });
    },
  );

  server.registerTool(
    "scan_document",
    {
      title: "Scan a document for red flags",
      description: "Deterministic clause scan of a lease, freelance contract, job offer, scholarship bond, US insurance denial or US medical bill.",
      inputSchema: {
        text: z.string().min(20).max(400_000),
        pack: z.enum(["lease", "freelance", "job_offer", "scholarship_bond", "insurance_denial", "medical_bill"]).optional(),
        jurisdiction: z.string().max(8).optional(),
      },
    },
    async ({ text, pack, jurisdiction }) => {
      const id = pack ?? detectPacks(text, packs)[0]?.id;
      const p = packs.find((x) => x.id === id);
      if (!p) return json({ error: "could not detect the document type; pass `pack`" });
      const r = scanDocument(text, p, { jurisdiction });
      return json({ pack: r.pack, risk_score: r.riskScore, findings: r.findings.map((f) => ({ id: f.ruleId, severity: f.severity, title: f.title, basis: f.basis, matched: f.spans.map((s) => s.text), pushback: f.pushback, evidence: f.evidence.map((e) => ({ quote: e.quote, ...cite(e.source_id) })) })) });
    },
  );

  server.registerTool(
    "list_contradictions",
    { title: "List contradictions between official sources", description: "Verbatim, side-by-side conflicts between official pages, PDFs and sister offices, with the stricter path.", inputSchema: {} },
    async () => json(corpus.contradictions.map((c) => ({ ...c, sides: c.sides.map((s) => ({ ...s, ...cite(s.source_id) })) }))),
  );

  return server;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("mcp-server/src/index.ts")) {
  const server = await createServer();
  await server.connect(new StdioServerTransport());
}
