# Progress log

Running metrics and changelog. Updated on every pushed chunk.

## Metrics

| Metric | Value |
| --- | --- |
| Verified workflows | 4 (29 steps) |
| Verified opportunities | 1 |
| Sources in ledger (verified / total) | 15 / 15 |
| Verbatim quotes verified | 154 / 154 |
| Contradictions logged | 3 (official vs official) |
| Pre-flight rules | 30 |
| Red-flag rules | 0 |
| Locales with UI strings | 1 / 10 (infrastructure for 10, RTL boot) |
| Unit tests | 37 TS + 8 Python |
| Parse + plan latency | ~16 ms cold, <1 ms warm (parse 0.027 ms) |

## Changelog

### Chunk 2 · verified vertical slice (2026-12-30)
- **Pipeline** (`pipeline/`, uv): polite fetcher with fallback chain (identifiable UA → browser UA → Crawl4AI → reader proxy), lexbor/pypdf parsing (Docling when installed), verbatim quote verifier with SHA-256 ledger, contradiction miner (numeric facts + implied exchange rates), Parquet emitter, freshness monitor. Normalisation is pinned against the TypeScript twin by a shared fixture.
- **Data**: 15 official sources (European Commission/EACEA, German Missions in Pakistan, Federal Foreign Office, HCCH, HEC, Embassy of Pakistan Berlin, GOV.UK). Workflows: Erasmus Mundus Joint Masters, German student visa from Pakistan, Pakistani degree documents for use abroad, England & Wales deposit dispute. 154 quotes, all verified.
- **Findings surfaced by the build**: Germany objected to Pakistan's Apostille accession (HCCH), so the plan prunes the MOFA/apostille step for Germany and routes to German-mission certified copies (no HEC cross-attestation needed). Contradictions: blocked-account amount €11,904 (web) vs €11,208 (PDF checklist); exact-cash fee conversions at 216 vs 333 PKR/€; HEC fee Rs 3,000 (new system) vs Rs 1,000/700 (legacy manual still hosted).
- **Compiler + quality gate** (`scripts/compile-data.ts`): Zod validation, every quote checked against the ledger's verified hashes (a fabricated €60 fee fails the build), DAG checks, cross-references; emits corpus/shards/search docs/JSON Schemas/catalog.json/openapi.json/llms.txt/sitemap and regenerates `docs/CONTRADICTIONS.md`.
- **Synthesizer** (`packages/synthesizer`): deterministic goal parser (origin/destination/location, intents, field, funding, dates, money), blueprint assembly with destination-conditional step pruning and edge bridging, ASAP vs deadline targets, faster-mode fallback hint, pre-flight evaluator, cost aggregation.
- **UI**: hero Life-Goal Synthesizer with live token highlighting and parsed chips; blueprint with Constellation (pan/zoom/pinch/keyboard SVG DAG, critical path, locked/ready/done), backward Timeline (adaptive axis, freshness windows, `.ics` export), Pre-flight simulator, True-cost panel, Contradiction radar, printable Action Kit with QR citations, step drawer with three-register switch and narration, QR beam; workflow catalogue and detail pages; contradictions and method pages. Light, dark, mobile and RTL screenshots reviewed.
- **ADRs 014–018**: safe planning = typical × 1.5 capped at max; only evidence-backed cross-workflow edges; reader-proxy fallback; ≤30-word quotes; precompiled lexicon.

### Chunk 1 · scaffold (2026-12-30)
- pnpm monorepo: `apps/web` (Next.js 16.5.3 static export, React 19.3, Tailwind v4, motion 15), `packages/{schemas,dag-engine,redflag-engine,synthesizer,mcp-server}`.
- `@clearpath/schemas`, `@clearpath/dag-engine` (17 tests incl. 200 random-DAG property checks), design tokens, Watermelon UI components via shadcn CLI, Cmd+K shell, i18n infrastructure.
