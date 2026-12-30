# ClearPath

**The bureaucracy & opportunity operating system.** Type where you are and what you want to pull off, and ClearPath assembles a verified, dated, interactive plan in your browser in milliseconds: dependency graph, backward deadlines, rejection pre-flight, true costs, contradictions between official sources, and a printable action kit.

```
"Pakistani CS undergrad → fully funded master's in Germany, start Oct 2027"
"Student in London → landlord kept my £1,200 deposit"
"Remote developer → audit my freelance contract before signing"
"Pakistani CS graduate → master's in London, start Sep 2027"
```

- **$0 runtime.** A static site (`apps/web/out/`): no backend, no login, no runtime LLM, no API keys.
- **Grounded.** Every published step, fact, fee and rule carries an official source URL, a verbatim quote (≤ 30 words), the snapshot SHA-256 and a verification date. The build fails if a single quote stops matching its source. Applicant experience is labelled `community_tip` and never mixed with official rules.
- **Private.** Documents scanned in the X-Ray never leave the tab; plans live in browser storage; plans travel between devices inside a QR code.

> Information, not legal advice. Official sources are authoritative; ClearPath links to each one.

![Life-Goal Synthesizer and constellation](docs/screenshots/01-synthesizer-constellation.png)

## What it does

| Feature | Where | How |
| --- | --- | --- |
| Life-Goal Synthesizer | `/` | Deterministic parser (origin, destination, intents, field, funding, dates, money) → blueprint; ~0.03 ms parse |
| Bureaucracy Constellation | blueprint, workflow pages | Swim-lane DAG with pan/zoom/pinch/keyboard, critical path, locked/ready/done, expiry rings |
| Backward critical-path timeline | blueprint | Latest-safe starts from your deadline, ASAP ghost bars, document freshness windows, `.ics` export |
| Rejection pre-flight | blueprint | 37 deterministic rules from official requirements, risk score, remediation, evidence |
| Portal flight simulator | `/simulators/` | Non-submitting rehearsal of the German Consular Services Portal with quoted traps |
| Document X-Ray | `/xray/` | Web Worker + pdf.js, 59 clause rules over 6 document types, pushback wording, zero upload |
| Contradiction radar | `/contradictions/` | Official-vs-official conflicts mined from snapshots, verbatim side by side, stricter path, email draft |
| True cost engine | blueprint, `/costs/` | Spent vs parked vs conditional money; DuckDB-Wasm SQL over Parquet in the tab |
| Cmd+K search | everywhere | Quick actions + Orama typo-tolerant + pre-computed concept vectors (RRF) + Pagefind |
| Letter studio | `/letters/` | 6 jurisdiction-aware templates, react-hook-form + Zod, signature, print with QR citations |
| Three registers + 10 languages | everywhere | Plain / Standard / Verbatim official; UI in 10 locales with RTL; Urdu content packs |
| Audio walkthrough | workflow pages | Web Speech narration with a waveform scrubber per step |
| Offline vault & QR beam | `/vault/` | Service worker, corridor packs, on-device plan registry, compressed URL/QR transfer |
| Open civic graph | `/open-data/` | `llms.txt`, `openapi.json`, `catalog.json`, JSON Schemas, Parquet, MCP server, weekly freshness monitor |

![Timeline with document-freshness windows](docs/screenshots/02-timeline-expiry.png)

## Verified corpus (current)

5 workflows (Erasmus Mundus Joint Masters; German student visa from Pakistan; Pakistani degree documents for use abroad; UK Student visa; England & Wales deposit dispute), 1 scholarship, 37 pre-flight rules, 59 red-flag rules, 6 letter templates, 1 portal simulator, 3 contradictions. **219/219 verbatim quotes verified across 21 official sources** (European Commission/EACEA, German Missions in Pakistan, Federal Foreign Office, HCCH, HEC, Embassy of Pakistan Berlin, GOV.UK, HealthCare.gov, CMS). See `state/sources_ledger.json`, `docs/CONTRADICTIONS.md` and `docs/PROGRESS.md`.

Examples of what the build surfaced: Germany objected to Pakistan's Apostille accession (so the plan routes to German-mission certified copies instead of an apostille); the German missions in Pakistan publish €11,904 on their finance page but €11,208 on their PDF checklist; UK funds evidence gathered too early goes stale (28 days held, ending within 31 days of applying).

![Document X-Ray](docs/screenshots/03-document-xray.png)

## How it works

```
pipeline/ (Python, build time)                 packages/ (TypeScript)               apps/web (Next.js static export)
 discover → crawl → parse → verify → mine  ──▶  schemas      (Zod, JSON Schema)  ──▶  pages + Web Workers + service worker
 polite fetcher with transparent fallbacks      dag-engine   (CPM, expiry, .ics)      DuckDB-Wasm, pdf.js, Orama, Pagefind
 lexbor / pypdf / Docling                       synthesizer  (parser, assembly)
 verbatim quote check → SHA-256 ledger          redflag-engine (clause scanner)
 numeric contradiction mining                   mcp-server   (stdio MCP)
 Parquet + static embeddings
data/ (authored claims + evidence) ──scripts/compile-data.ts (quality gate)──▶ apps/web/public/{data,schemas,catalog.json,llms.txt,openapi.json}
```

1. **Author** claims in `data/` with verbatim quotes from official sources.
2. **Verify**: `pipeline` re-fetches every source (identifiable UA, then browser UA, Crawl4AI, and a reader proxy for geo-fenced official sites, each recorded in the ledger), hashes it and checks every quote.
3. **Compile**: `scripts/compile-data.ts` validates against `@clearpath/schemas`, refuses unverified quotes, checks the DAGs and cross-references, and emits static artifacts.
4. **Build**: `next build` (static export) + Pagefind index + versioned service worker.

## Commands

```bash
pnpm install
pnpm check                 # data gate + typecheck + lint + unit tests
pnpm build                 # compile data + static export to apps/web/out/
pnpm --filter @clearpath/web serve   # preview out/ on :4173
pnpm e2e --project=desktop           # Playwright + axe (needs: pnpm exec playwright install chromium)
pnpm mcp                   # stdio MCP server over the compiled corpus

cd pipeline && uv sync
uv run clearpath verify    # re-fetch sources, check quotes, update the ledger + freshness manifest
uv run clearpath mine      # contradiction candidates from numeric facts
bash scripts/refresh-data.sh   # verify → compile → Parquet → embeddings → check
```

## Repository map

| Path | What |
| --- | --- |
| `apps/web` | Next.js 16.5 static app (React 19, Tailwind v4, motion, Watermelon UI components) |
| `packages/schemas` | Zod schemas, JSON Schema export, quote normalisation (pinned against Python) |
| `packages/dag-engine` | Topological bundling, backward critical path, opening windows, expiry collisions, layout, `.ics` |
| `packages/synthesizer` | Goal parser, blueprint assembly, pre-flight evaluator, costs, letters, simulator traps |
| `packages/redflag-engine` | Clause scanner (presence/absence/unless/requires, duplicates, pushback drafts) |
| `packages/mcp-server` | stdio MCP server: search, get_workflow, plan, preflight, scan_document, list_contradictions |
| `pipeline` | Python build-time compiler (uv) |
| `data` | Sources, workflows, opportunities, pre-flight, contradictions, red flags, letters, simulators, translations |
| `state` | Task queue and sources ledger |
| `docs` | ADRs, progress log, contradictions log, screenshots |

## Deploying

`pnpm build` produces `apps/web/out/`, which any static host can serve. Set `SITE_URL` (or `NEXT_PUBLIC_SITE_URL`) at build time so `sitemap.xml`, `llms.txt`, `catalog.json` and `openapi.json` carry your domain. If your host caps files below ~34 MB, build with `CLEARPATH_DUCKDB=cdn` so DuckDB-Wasm loads from jsDelivr.

The GitHub Actions in `.github/workflows/` run CI on every push and a weekly freshness monitor that opens an issue when an official source's text changes.

## License

MIT. Quoted official texts belong to their publishers and are reproduced as short verbatim evidence with links to the source. UI and content translations are AI-generated at build time and labelled as such.
