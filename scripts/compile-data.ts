/**
 * ClearPath data compiler + quality gate.
 *
 *   node scripts/compile-data.ts           validate data/, then emit static artifacts into apps/web/public/
 *   node scripts/compile-data.ts --check   validate only (CI / pre-commit)
 *
 * Gate (any failure exits 1):
 *  - every file parses against @clearpath/schemas
 *  - every evidence quote is in the ledger's verified set for its source (run `uv run clearpath verify` first)
 *  - every step has >= 1 evidence item from an official, verified source
 *  - every workflow DAG is acyclic with no dangling edges; cross-workflow edges point at real steps
 *  - cost ids, pre-flight variables/options, contradiction and template references resolve
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Contradiction,
  Corpus,
  LetterTemplate,
  Opportunity,
  PreflightPack,
  RedFlagPack,
  Simulator,
  Source,
  SourcesLedger,
  Workflow,
  WorkflowTranslation,
  normalizeQuote,
  schemaRegistry,
  z,
  type Evidence,
  type LedgerEntry,
} from "../packages/schemas/src/index.ts";
import { buildGraph } from "../packages/dag-engine/src/index.ts";
import { conditionVars } from "../packages/synthesizer/src/preflight.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data");
const PUBLIC = join(ROOT, "apps", "web", "public");
const CHECK_ONLY = process.argv.includes("--check");
const SITE_URL = (process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://clearpath.example").replace(/\/$/, "");

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function listJson(dir: string): string[] {
  const abs = join(DATA, dir);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".json")) out.push(p);
    }
  };
  walk(abs);
  return out.sort();
}

function parseFile<T>(schema: z.ZodType<T>, path: string, many: boolean): T[] {
  const raw = readJson(path);
  const items = many && Array.isArray(raw) ? raw : [raw];
  const out: T[] = [];
  items.forEach((item, i) => {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
    else for (const issue of r.error.issues) err(`${relative(ROOT, path)}${items.length > 1 ? `[${i}]` : ""} ${issue.path.join(".")}: ${issue.message}`);
  });
  return out;
}

const quoteHash = (q: string) => createHash("sha256").update(normalizeQuote(q), "utf8").digest("hex").slice(0, 16);

// ------------------------------------------------------------------ load
const sources = parseFile(Source, join(DATA, "sources.json"), true);
const sourceById = new Map(sources.map((s) => [s.id, s]));
if (sourceById.size !== sources.length) err("data/sources.json: duplicate source ids");

const ledgerPath = join(ROOT, "state", "sources_ledger.json");
const ledger = existsSync(ledgerPath) ? SourcesLedger.parse(readJson(ledgerPath)) : { generated_at: new Date().toISOString(), entries: [] };
const ledgerById = new Map<string, LedgerEntry>(ledger.entries.map((e) => [e.source_id, e]));

const workflows = listJson("workflows").flatMap((p) => parseFile(Workflow, p, false));
const opportunities = listJson("opportunities").flatMap((p) => parseFile(Opportunity, p, true));
const preflight = listJson("preflight").flatMap((p) => parseFile(PreflightPack, p, false));
const contradictions = listJson("contradictions").flatMap((p) => parseFile(Contradiction, p, true));
const letters = listJson("letters").flatMap((p) => parseFile(LetterTemplate, p, true));
const simulators = listJson("simulators").flatMap((p) => parseFile(Simulator, p, true));
const redflags = listJson("redflags").flatMap((p) => parseFile(RedFlagPack, p, false));
const translations = listJson("i18n").flatMap((p) => parseFile(WorkflowTranslation, p, true));

// ------------------------------------------------------------------ evidence gate
let quotesChecked = 0;
function checkEvidence(ev: Evidence[], where: string, requireOfficial: boolean) {
  let officialVerified = 0;
  for (const e of ev) {
    quotesChecked++;
    const src = sourceById.get(e.source_id);
    if (!src) {
      err(`${where}: unknown source_id "${e.source_id}"`);
      continue;
    }
    const led = ledgerById.get(e.source_id);
    if (!led) {
      err(`${where}: source "${e.source_id}" has no ledger entry (run: cd pipeline && uv run clearpath verify)`);
      continue;
    }
    if (!led.verified_quotes.includes(quoteHash(e.quote))) {
      err(`${where}: quote not verified verbatim in ${e.source_id} (status ${led.verification_status}): “${e.quote.slice(0, 80)}…”`);
      continue;
    }
    if (src.kind === "official") officialVerified++;
  }
  if (requireOfficial && officialVerified === 0) err(`${where}: needs at least one verified official evidence item`);
}

const ids = new Set<string>();
const stepIndex = new Map<string, Set<string>>();
for (const w of workflows) {
  if (ids.has(w.id)) err(`duplicate workflow id ${w.id}`);
  ids.add(w.id);
  stepIndex.set(w.id, new Set(w.steps.map((s) => s.id)));
}

for (const w of workflows) {
  const costIds = new Set(w.costs.map((c) => c.id));
  const docIds = new Set(w.documents.map((d) => d.id));
  for (const s of w.steps) {
    const where = `workflow ${w.id} › step ${s.id}`;
    checkEvidence(s.evidence, where, true);
    if (s.duration_evidence) checkEvidence(s.duration_evidence, `${where} (duration)`, false);
    if (s.deadline) {
      checkEvidence(s.deadline.evidence, `${where} (deadline)`, true);
      if (s.deadline.intake.from > s.deadline.intake.to) err(`${where}: deadline intake window is reversed`);
    }
    for (const c of s.cost_ids) if (!costIds.has(c)) err(`${where}: unknown cost id ${c}`);
    for (const d of s.depends_on) {
      if (!d.includes(":")) continue;
      const [wf, st] = d.split(":") as [string, string];
      if (!stepIndex.has(wf)) err(`${where}: cross-workflow edge to unknown workflow ${wf}`);
      else if (!stepIndex.get(wf)!.has(st)) err(`${where}: cross-workflow edge to unknown step ${d}`);
    }
    for (const p of s.produces) if (!docIds.has(p)) warnings.push(`${where}: produces undeclared document ${p}`);
  }
  for (const r of w.requires_workflows) if (!ids.has(r) || r === w.id) err(`workflow ${w.id}: requires unknown workflow ${r}`);
  for (const a of w.alternatives) {
    if (!ids.has(a) || a === w.id) err(`workflow ${w.id}: unknown alternative ${a}`);
    // alternatives are symmetric, so neither side can be planned alongside the other
    else if (!workflows.find((x) => x.id === a)!.alternatives.includes(w.id)) err(`workflow ${w.id}: alternative ${a} does not list ${w.id} back`);
    if (w.requires_workflows.includes(a)) err(`workflow ${w.id}: ${a} cannot be both required and an alternative`);
  }
  for (const f of w.facts) checkEvidence(f.evidence, `workflow ${w.id} › fact ${f.id}`, true);
  for (const c of w.costs) if (c.evidence.length) checkEvidence(c.evidence, `workflow ${w.id} › cost ${c.id}`, c.basis === "official");
  try {
    buildGraph([w], { strict: true });
  } catch (e) {
    err(`workflow ${w.id}: ${(e as Error).message}`);
  }
}

for (const o of opportunities) {
  checkEvidence(o.evidence, `opportunity ${o.id}`, true);
  for (const c of o.coverage) checkEvidence(c.evidence, `opportunity ${o.id} › coverage ${c.label}`, true);
  checkEvidence(o.deadline.evidence, `opportunity ${o.id} › deadline`, false);
  if (o.workflow_id && !ids.has(o.workflow_id)) err(`opportunity ${o.id}: unknown workflow ${o.workflow_id}`);
}

for (const p of preflight) {
  if (!ids.has(p.workflow_id)) err(`preflight ${p.id}: unknown workflow ${p.workflow_id}`);
  const vars = new Map(p.variables.map((v) => [v.id, v]));
  for (const r of p.rules) {
    const where = `preflight ${p.id} › rule ${r.id}`;
    if (r.basis !== "estimate") checkEvidence(r.evidence, where, r.basis === "official");
    for (const v of conditionVars(r.when)) if (!vars.has(v)) err(`${where}: condition uses undefined variable ${v}`);
    const check = (c: typeof r.when) => {
      if ("all" in c) c.all.forEach(check);
      else if ("any" in c) c.any.forEach(check);
      else if ("not" in c) check(c.not);
      else {
        const v = vars.get(c.var);
        if (v?.type === "enum" && (c.op === "eq" || c.op === "neq" || c.op === "in")) {
          const allowed = new Set(v.options?.map((o) => o.value));
          const vals = Array.isArray(c.value) ? c.value : [c.value];
          for (const x of vals) if (!allowed.has(String(x))) err(`${where}: value "${String(x)}" is not an option of ${c.var}`);
        }
      }
    };
    check(r.when);
  }
}

for (const c of contradictions) {
  for (const w of c.workflow_ids) if (!ids.has(w)) err(`contradiction ${c.id}: unknown workflow ${w}`);
  checkEvidence(c.sides.map((s) => ({ source_id: s.source_id, quote: s.quote })), `contradiction ${c.id}`, true);
  if (new Set(c.sides.map((s) => s.normalized_value)).size < 2) err(`contradiction ${c.id}: sides do not disagree`);
}

for (const l of letters) {
  const fieldIds = new Set(l.fields.map((f) => f.id));
  for (const m of l.body.matchAll(/\{\{\s*[#/^]?\s*([a-z][a-z0-9_]*)\s*\}\}/g)) if (!fieldIds.has(m[1]!) && !["today"].includes(m[1]!)) err(`letter ${l.id}: body uses unknown field ${m[1]}`);
  for (const c of l.citations) if (!sourceById.has(c.source_id)) err(`letter ${l.id}: unknown citation source ${c.source_id}`);
  for (const w of l.workflow_ids) if (!ids.has(w)) err(`letter ${l.id}: unknown workflow ${w}`);
}

for (const s of simulators) {
  if (!ids.has(s.workflow_id)) err(`simulator ${s.id}: unknown workflow ${s.workflow_id}`);
  if (s.step_id && !stepIndex.get(s.workflow_id)?.has(s.step_id)) err(`simulator ${s.id}: unknown step ${s.step_id}`);
  for (const sc of s.screens) for (const f of sc.fields) for (const t of f.traps) {
    if (t.basis === "official") checkEvidence(t.evidence, `simulator ${s.id} › ${f.id}`, true);
    if (t.check === "pattern" && typeof t.value === "string") {
      try { new RegExp(t.value, "u"); } catch { err(`simulator ${s.id} › ${f.id}: invalid pattern`); }
    }
  }
}

for (const pack of redflags) {
  for (const p of pack.detect) {
    try { new RegExp(p.re, p.flags ?? "iu"); } catch (e) { err(`redflag ${pack.id} detect: ${(e as Error).message}`); }
  }
  for (const r of pack.rules) {
    for (const p of [...r.patterns, ...r.unless]) {
      try { new RegExp(p.re, p.flags ?? "giu"); } catch (e) { err(`redflag ${pack.id} › ${r.id}: ${(e as Error).message}`); }
    }
    if (r.evidence.length) checkEvidence(r.evidence, `redflag ${pack.id} › ${r.id}`, r.basis !== "practice_guideline");
  }
}

for (const t of translations) {
  const steps = stepIndex.get(t.workflow_id);
  if (!steps) err(`translation ${t.locale}/${t.workflow_id}: unknown workflow`);
  else for (const sid of Object.keys(t.steps)) if (!steps.has(sid)) err(`translation ${t.locale}/${t.workflow_id}: unknown step ${sid}`);
}

const referenced = new Set<string>();
const walk = (n: unknown) => {
  if (Array.isArray(n)) n.forEach(walk);
  else if (n && typeof n === "object") {
    const o = n as Record<string, unknown>;
    if (typeof o.source_id === "string") referenced.add(o.source_id);
    Object.values(o).forEach(walk);
  }
};
walk([workflows, opportunities, preflight, contradictions, letters, simulators, redflags]);
for (const s of sources) if (!referenced.has(s.id)) warnings.push(`source ${s.id} is not referenced by any evidence`);

// ------------------------------------------------------------------ last_verified
// The published last_verified is the oldest snapshot behind a record's quotes: every quote in it was checked
// against a snapshot fetched on or after that day. A file claiming a later day than its evidence supports fails.
const snapshotDay = (id: string) => ledgerById.get(id)?.retrieved_at?.slice(0, 10);
function derivedVerified(where: string, authored: string, evs: Evidence[]): string {
  const day = evs
    .map((e) => snapshotDay(e.source_id))
    .filter((d): d is string => Boolean(d))
    .sort()[0];
  if (!day) return authored;
  if (authored > day) err(`${where}: last_verified ${authored} is later than its oldest evidence snapshot (${day})`);
  return day;
}
for (const w of workflows) {
  const evs = [
    ...w.steps.flatMap((s) => [...s.evidence, ...(s.duration_evidence ?? []), ...(s.deadline?.evidence ?? [])]),
    ...w.facts.flatMap((f) => f.evidence),
    ...w.costs.flatMap((c) => c.evidence),
    ...(w.cycle?.status_evidence ?? []),
  ];
  w.last_verified = derivedVerified(`workflow ${w.id}`, w.last_verified, evs);
}
for (const p of preflight) p.last_verified = derivedVerified(`preflight ${p.id}`, p.last_verified, p.rules.flatMap((r) => r.evidence));
for (const o of opportunities) o.last_verified = derivedVerified(`opportunity ${o.id}`, o.last_verified, [...o.evidence, ...o.coverage.flatMap((c) => c.evidence), ...o.deadline.evidence]);
// ------------------------------------------------------------------ report
for (const w of warnings) console.warn(`warn  ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`error ${e}`);
  console.error(`\n✗ ${errors.length} error(s). Nothing was emitted.`);
  process.exit(1);
}
const stats = {
  workflows: workflows.length,
  steps: workflows.reduce((n, w) => n + w.steps.length, 0),
  opportunities: opportunities.length,
  preflight_rules: preflight.reduce((n, p) => n + p.rules.length, 0),
  contradictions: contradictions.length,
  letters: letters.length,
  simulators: simulators.length,
  redflag_rules: redflags.reduce((n, p) => n + p.rules.length, 0),
  translations: translations.length,
  sources: sources.length,
  sources_verified: ledger.entries.filter((e) => e.verification_status === "verified").length,
  quotes_checked: quotesChecked,
};
console.log(`✓ data valid: ${JSON.stringify(stats)}`);
if (CHECK_ONLY) process.exit(0);

// ------------------------------------------------------------------ emit
const generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const version = createHash("sha256")
  .update(JSON.stringify({ workflows, opportunities, preflight, contradictions, letters, simulators, sources, redflags, translations }))
  .digest("hex")
  .slice(0, 12);

const corpus = Corpus.parse({
  version,
  generated_at: generatedAt,
  sources,
  ledger: Object.fromEntries(
    ledger.entries.map((e) => [e.source_id, { http_status: e.http_status, sha256: e.sha256, retrieved_at: e.retrieved_at, verification_status: e.verification_status, confidence: e.confidence }]),
  ),
  workflows,
  opportunities,
  preflight,
  contradictions,
  letters,
  simulators,
});

const write = (rel: string, content: string) => {
  const p = join(PUBLIC, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
};
const json = (v: unknown) => JSON.stringify(v) + "\n";

write("data/corpus.json", json(corpus));
write("data/redflags.json", json({ version, packs: redflags }));
write("data/translations.json", json({ version, translations }));
for (const w of workflows) write(`data/workflows/${w.id}.json`, json({ ...w, sources: [...new Set(w.steps.flatMap((s) => s.evidence.map((e) => e.source_id)))].map((id) => sourceById.get(id)) }));
write("data/stats.json", json({ ...stats, version, generated_at: generatedAt }));

// search documents (Orama builds its index in the browser from these)
const docs: { id: string; type: string; title: string; body: string; href: string; tags: string }[] = [];
for (const w of workflows) {
  docs.push({ id: `wf:${w.id}`, type: "workflow", title: w.title, body: `${w.summary.standard} ${w.intents.join(" ")}`, href: `/workflows/${w.id}/`, tags: w.tags.join(" ") });
  for (const s of w.steps) docs.push({ id: `st:${w.id}:${s.id}`, type: "step", title: s.title, body: `${s.text.standard} ${s.evidence.map((e) => e.quote).join(" ")}`, href: `/workflows/${w.id}/#${s.id}`, tags: `${w.title} ${s.lane}` });
  for (const f of w.facts) docs.push({ id: `fa:${w.id}:${f.id}`, type: "fact", title: `${f.label}: ${f.value} ${f.unit}`, body: f.evidence.map((e) => e.quote).join(" "), href: `/workflows/${w.id}/#facts`, tags: w.title });
}
for (const o of opportunities) docs.push({ id: `op:${o.id}`, type: "opportunity", title: o.name, body: o.summary.standard, href: `/opportunities/#${o.id}`, tags: o.levels.join(" ") });
for (const c of contradictions) docs.push({ id: `co:${c.id}`, type: "contradiction", title: c.topic, body: c.analysis, href: `/contradictions/#${c.id}`, tags: c.attribute });
for (const l of letters) docs.push({ id: `le:${l.id}`, type: "letter", title: l.title, body: `${l.description} ${l.when_to_use}`, href: `/letters/${l.id}/`, tags: l.category });
for (const s of simulators) docs.push({ id: `si:${s.id}`, type: "simulator", title: s.title, body: s.intro, href: `/simulators/${s.id}/`, tags: s.portal.name });
write("data/search-docs.json", json(docs));
const semPath = join(PUBLIC, "data", "semantic.json");
if (existsSync(semPath)) {
  const sem = JSON.parse(readFileSync(semPath, "utf8")) as { docIds: string[] };
  const fresh = new Set(docs.map((d) => d.id));
  const stale = sem.docIds.length !== fresh.size || sem.docIds.some((id) => !fresh.has(id));
  if (stale) console.warn("warn  data/semantic.json is stale: run `cd pipeline && uv run clearpath embed` (concept search falls back gracefully)");
}

// JSON Schemas for open-data consumers
for (const [name, schema] of Object.entries(schemaRegistry)) {
  try {
    write(`schemas/${name}.schema.json`, JSON.stringify(z.toJSONSchema(schema as z.ZodType, { unrepresentable: "any" }), null, 2) + "\n");
  } catch (e) {
    warnings.push(`schema export ${name}: ${(e as Error).message}`);
  }
}

// catalog.json (DCAT-flavoured)
const catalog = {
  "@context": "https://www.w3.org/ns/dcat.jsonld",
  "@type": "Catalog",
  title: "ClearPath civic graph",
  description: "Verified, evidence-backed workflows for visas, scholarships, document chains and everyday legal survival. Every claim links to an official source with a verbatim quote and snapshot hash.",
  license: "https://opensource.org/license/mit",
  modified: generatedAt,
  version,
  homepage: SITE_URL,
  stats,
  dataset: [
    { title: "Corpus (all artifacts)", mediaType: "application/json", downloadURL: `${SITE_URL}/data/corpus.json`, conformsTo: `${SITE_URL}/schemas/Corpus.schema.json` },
    ...workflows.map((w) => ({ title: w.title, identifier: w.id, mediaType: "application/json", downloadURL: `${SITE_URL}/data/workflows/${w.id}.json`, modified: w.last_verified, spatial: w.jurisdictions })),
    ...["workflows", "steps", "costs", "facts", "sources", "opportunities"].map((t) => ({ title: `${t} table`, mediaType: "application/vnd.apache.parquet", downloadURL: `${SITE_URL}/data/parquet/${t}.parquet` })),
    { title: "Red-flag clause rules", mediaType: "application/json", downloadURL: `${SITE_URL}/data/redflags.json` },
    { title: "Freshness manifest (source text hashes)", mediaType: "application/json", downloadURL: `${SITE_URL}/data/freshness_manifest.json` },
  ],
};
write("catalog.json", JSON.stringify(catalog, null, 2) + "\n");
if (existsSync(join(DATA, "freshness_manifest.json"))) write("data/freshness_manifest.json", readFileSync(join(DATA, "freshness_manifest.json"), "utf8"));

// openapi.json: the static site *is* the API (GET only, no auth, CORS depends on host)
const openapi = {
  openapi: "3.1.0",
  info: { title: "ClearPath static civic graph API", version, license: { name: "MIT", identifier: "MIT" }, description: "Read-only JSON/Parquet files served statically. No keys, no rate limits beyond your host's." },
  servers: [{ url: SITE_URL }],
  paths: {
    "/data/corpus.json": { get: { summary: "Full compiled corpus", responses: { "200": { description: "Corpus", content: { "application/json": { schema: { $ref: `${SITE_URL}/schemas/Corpus.schema.json` } } } } } } },
    "/data/workflows/{id}.json": { get: { summary: "One workflow with its sources", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", enum: workflows.map((w) => w.id) } }], responses: { "200": { description: "Workflow", content: { "application/json": { schema: { $ref: `${SITE_URL}/schemas/Workflow.schema.json` } } } } } } },
    "/data/redflags.json": { get: { summary: "Red-flag clause rule packs", responses: { "200": { description: "Rule packs" } } } },
    "/data/search-docs.json": { get: { summary: "Flat search documents", responses: { "200": { description: "Documents" } } } },
    "/data/parquet/{table}.parquet": { get: { summary: "Parquet tables for DuckDB", parameters: [{ name: "table", in: "path", required: true, schema: { type: "string", enum: ["workflows", "steps", "costs", "facts", "sources", "opportunities"] } }], responses: { "200": { description: "Parquet file", content: { "application/vnd.apache.parquet": {} } } } } },
    "/catalog.json": { get: { summary: "DCAT catalog", responses: { "200": { description: "Catalog" } } } },
    "/llms.txt": { get: { summary: "LLM-oriented index", responses: { "200": { description: "Markdown text", content: { "text/plain": {} } } } } },
  },
};
write("openapi.json", JSON.stringify(openapi, null, 2) + "\n");

// llms.txt
const llms = [
  "# ClearPath",
  "",
  "> Verified, evidence-backed civic workflows (visas, scholarships, document chains, tenant and contract survival). Every step cites an official source with a verbatim quote, a snapshot SHA-256 and a last-verified date. Static files only: no API key, no runtime model.",
  "",
  "Rules for agents: quote the `evidence[].quote` verbatim with its `source_id` URL; treat `community_tip` as anecdotal; check `last_verified`; never present ClearPath as legal advice.",
  "",
  "## Data",
  `- [Corpus JSON](${SITE_URL}/data/corpus.json): all workflows, opportunities, pre-flight rules, contradictions, templates, simulators, sources and ledger status`,
  `- [Catalog](${SITE_URL}/catalog.json): DCAT catalog of every dataset`,
  `- [OpenAPI](${SITE_URL}/openapi.json): static GET endpoints`,
  `- [JSON Schemas](${SITE_URL}/schemas/Corpus.schema.json)`,
  `- [Parquet tables](${SITE_URL}/data/parquet/steps.parquet): workflows, steps, costs, facts, sources, opportunities`,
  `- [Freshness manifest](${SITE_URL}/data/freshness_manifest.json): normalised-text hashes of every official source`,
  "- MCP server: `packages/mcp-server` in the repository (stdio; tools: search, get_workflow, plan, list_contradictions)",
  "",
  "## Workflows",
  ...workflows.map((w) => `- [${w.title}](${SITE_URL}/data/workflows/${w.id}.json): ${w.summary.standard.split(". ")[0]}. Jurisdictions ${w.jurisdictions.join(", ")}; last verified ${w.last_verified}.`),
  "",
  "## Contradictions between official sources",
  ...contradictions.map((c) => `- ${c.topic} (${c.status}): ${c.stricter_path}`),
  "",
  "## Optional",
  `- [Repository](https://github.com/muhmdusman/universal-burecracy)`,
  "",
].join("\n");
write("llms.txt", llms);

// sitemap + robots
const pages = ["/", "/workflows/", "/xray/", "/simulators/", "/contradictions/", "/costs/", "/letters/", "/opportunities/", "/vault/", "/open-data/", "/about/", ...workflows.map((w) => `/workflows/${w.id}/`), ...letters.map((l) => `/letters/${l.id}/`), ...simulators.map((s) => `/simulators/${s.id}/`)];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${generatedAt.slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);

// docs/CONTRADICTIONS.md is generated so the human-readable log never drifts from the data
const ledgerSha = (id: string) => ledgerById.get(id)?.sha256?.slice(0, 16) ?? "n/a";
const contraMd = [
  "# Contradictions log",
  "",
  "Generated by `scripts/compile-data.ts` from `data/contradictions/`. Candidates are mined by `uv run clearpath mine` (numeric facts and implied exchange rates across verified snapshots), then reviewed. Every side below is a verbatim quote verified against the snapshot whose SHA-256 is shown.",
  "",
  `_${contradictions.length} logged · generated ${generatedAt}_`,
  "",
  ...contradictions.flatMap((c) => [
    `## ${c.topic}`,
    "",
    `- **Severity:** ${c.severity} · **Status:** ${c.status} · **Attribute:** \`${c.attribute}\` · detected ${c.detected_at}, checked ${c.last_checked}`,
    ...c.sides.map((sd) => `- **${sd.normalized_value}** — ${sourceById.get(sd.source_id)?.publisher}, [${sourceById.get(sd.source_id)?.title}](${sourceById.get(sd.source_id)?.url}) (${sd.locator ?? ""}), sha256 \`${ledgerSha(sd.source_id)}…\`\n  > ${sd.quote}`),
    `- **Analysis:** ${c.analysis}`,
    `- **Stricter path:** ${c.stricter_path}`,
    "",
  ]),
].join("\n");
writeFileSync(join(ROOT, "docs", "CONTRADICTIONS.md"), contraMd + "\n");

// The README's corpus summary is generated between markers for the same reason.
const readmePath = join(ROOT, "README.md");
const README_RE = /<!-- corpus:start[^>]*-->[\s\S]*?<!-- corpus:end -->/;
const readme = readFileSync(readmePath, "utf8");
if (README_RE.test(readme)) {
  const verifiedIds = new Set(ledger.entries.filter((e) => e.verification_status === "verified").map((e) => e.source_id));
  const publishers = [...new Set(sources.filter((s) => verifiedIds.has(s.id)).map((s) => s.publisher))];
  const blocked = ledger.entries.filter((e) => e.verification_status === "bot_blocked_manual_check").map((e) => sourceById.get(e.source_id)?.publisher ?? e.source_id);
  const qv = ledger.entries.reduce((n, e) => n + e.quotes_verified, 0);
  const qc = ledger.entries.reduce((n, e) => n + e.quotes_checked, 0);
  const block = [
    "<!-- corpus:start (generated by scripts/compile-data.ts; edit data/, not this block) -->",
    `${workflows.length} workflows (${workflows.map((w) => w.title).join("; ")}), ${opportunities.length} opportunities, ${stats.preflight_rules} pre-flight rules, ${stats.redflag_rules} red-flag rules, ${letters.length} letter templates, ${simulators.length} portal simulator${simulators.length === 1 ? "" : "s"}, ${contradictions.length} contradictions.`,
    "",
    `**${qv}/${qc} verbatim quotes verified across ${verifiedIds.size} official sources** from ${publishers.join("; ")}.${blocked.length ? ` ${blocked.length} source${blocked.length === 1 ? " is" : "s are"} recorded as bot-blocked (${[...new Set(blocked)].join("; ")}) and back no claims.` : ""} See \`state/sources_ledger.json\`, \`docs/CONTRADICTIONS.md\` and \`docs/PROGRESS.md\`.`,
    "<!-- corpus:end -->",
  ].join("\n");
  const next = readme.replace(README_RE, block);
  if (next !== readme) writeFileSync(readmePath, next);
}

console.log(`✓ emitted corpus ${version} (${workflows.length} workflows, ${docs.length} search docs) to ${relative(ROOT, PUBLIC)}/`);
for (const w of warnings.filter((w) => w.startsWith("schema export"))) console.warn(`warn  ${w}`);
