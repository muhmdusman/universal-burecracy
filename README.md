# ClearPath

**The bureaucracy & opportunity operating system.** Type where you are and what you want to pull off ("Pakistani CS undergrad → fully funded master's in Germany", "Student in London → landlord kept my £1,200 deposit", "Remote developer → audit my freelance contract") and ClearPath assembles a verified, dated, interactive plan in your browser: dependency graph, backward deadlines, rejection pre-flight, hidden costs, official contradictions and a printable action kit.

- **$0 runtime.** A static site (`apps/web/out/`). No backend, no login, no runtime LLM or API keys.
- **Grounded.** Every published rule carries an official source URL, a verbatim quote, a snapshot SHA-256 and a `last_verified` date. Applicant experience is labelled `community_tip`, never mixed with official rules.
- **Private.** Documents you scan in the X-Ray never leave the tab. Plans live in your browser's storage.

> Information, not legal advice. Official sources are authoritative; ClearPath links to each one.

## How it works

```
pipeline/ (Python, build time)            packages/ (TypeScript, shared)        apps/web (Next.js static export)
 discovery → crawl → parse → verify  ──▶   schemas (Zod)                    ──▶  Life-Goal Synthesizer, Constellation,
 (seed lists, httpx/Crawl4AI,              dag-engine (CPM, expiry, .ics)        Timeline, Pre-flight, X-Ray, Costs,
  Docling/fallbacks, quote checks,         synthesizer (goal parser)             Contradictions, Letters, Simulators,
  SHA-256 ledger)                          redflag-engine (clause scanner)       Search, Vault, Open data
 data/ (authored claims + evidence) ──compile──▶ apps/web/public/data/*  (JSON shards, Parquet, catalog, llms.txt)
```

1. **Author** claims in `data/` with verbatim quotes from official sources.
2. **Verify**: `pipeline` fetches every source, hashes it and checks each quote verbatim; results go to `state/sources_ledger.json`.
3. **Compile**: `scripts/compile-data.ts` validates everything against `@clearpath/schemas` and emits static artifacts.
4. **Build**: `next build` (static export) + Pagefind index.

## Commands

```bash
pnpm install
pnpm test            # vitest (engines, schemas, data invariants)
pnpm typecheck
pnpm lint
pnpm build           # compile data + static export to apps/web/out/
pnpm --filter @clearpath/web serve   # preview out/ on :4173

cd pipeline && uv sync && uv run clearpath verify   # re-fetch sources, check quotes, update ledger
```

## Repository map

| Path | What |
| --- | --- |
| `apps/web` | Next.js 16 static app (React 19, Tailwind v4, motion, Watermelon UI) |
| `packages/schemas` | Zod schemas + JSON Schema export for every artifact |
| `packages/dag-engine` | Topological bundler, backward critical-path scheduler, expiry collisions, `.ics` |
| `packages/synthesizer` | Deterministic natural-language goal parser + blueprint assembly |
| `packages/redflag-engine` | Deterministic clause scanner for leases, contracts, offers, bonds, denials, bills |
| `packages/mcp-server` | stdio MCP server over the compiled civic graph |
| `pipeline` | Python compiler: crawl, parse, verify, freshness |
| `data` | Authored, evidence-backed workflows, opportunities, rules, templates |
| `state` | Task queue and sources ledger |
| `docs` | Decisions (ADRs), progress, contradictions |

## Deploying

`pnpm build` produces `apps/web/out/`, which any static host can serve. If your host caps file sizes below ~34 MB, build with `CLEARPATH_DUCKDB=cdn` so the DuckDB-Wasm engine loads from jsDelivr instead of being self-hosted.

## License

MIT. Quoted official texts belong to their publishers and are reproduced as short verbatim evidence with links to the source.
