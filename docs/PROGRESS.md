# Progress log

Running metrics and changelog. Updated on every pushed chunk.

## Metrics

| Metric | Value |
| --- | --- |
| Verified workflows | 10 (74 steps) |
| Verified opportunities | 2 |
| Sources in ledger (verified / total) | 39 / 41 (EUR-Lex and travel.state.gov bot-blocked; they back no claims) |
| Verbatim quotes verified | 376 / 376 |
| Contradictions logged | 3 (official vs official) |
| Pre-flight rules | 74 |
| Red-flag rules | 59 in 6 packs (12 law/official-guidance backed) |
| Locales with UI strings | 10 / 10 (AI-translated, labelled); Urdu content packs for 2 workflows |
| Tests | 64 unit (TS) + 16 Python + 21 Playwright E2E/axe |
| Parse + plan latency | ~16 ms cold, <1 ms warm (parse 0.027 ms) |

## Changelog

### Chunk 15 · Germany Opportunity Card + study/work purpose filter (2026-12-30)
- Job-seeker workflow from the German Missions in Pakistan (Opportunity Card page and PDF checklist): degree recognised via anabin printouts or a ZAB Statement of Comparability, HEC-attested degrees and transcripts, English and/or German language certificates, €1,027 per month of stay plus €500 for the return ticket, Consular Services Portal (Islamabad) or checklist appointment (Karachi), €75 fee paid in PKR; 6 pre-flight rules.
- Planner: a "study" goal never gets a work visa and a "work" goal never gets a student visa; `requires_workflows` pulls prerequisite workflows (degree attestation) into the bundle with the reason shown, unless the user removed them.
- Costs: monthly amounts default to 12 months and are adjustable (×1–36) in the True-cost panel.
- Crawl4AI now runs in the sandbox (system Node for Playwright's driver); challenge pages it renders are rejected like any other bot challenge. make-it-in-germany.com still renders as an empty JS shell, so the points system is not claimed.

### Chunk 14 · US F-1 corridor + proxy-aware block detection (2026-12-30)
- F-1 workflow from DHS Study in the States (I-901, Form I-20, visa application, financial ability) and the ICE fee page: SEVP-certified admission, financial evidence before the I-20, signatures, $350 SEVIS fee and receipt, embassy application, interview with financial evidence, post-issuance checks; 6 pre-flight rules.
- travel.state.gov blocks both direct fetches and the reader proxy (Cloudflare 403); the fetcher now reads the proxy's upstream status, so the source is recorded as `bot_blocked_manual_check` and the visa-fee cost is shown as "check manually".

### Chunk 13 · Canada study permit + link integrity (2026-12-30)
- IRCC-verified workflow (eligibility, documents, financial support, how to apply, fee list): DLI letter of acceptance, PAL/TAL (CAQ in Quebec), CAN$23,448/year living funds for applications from 1 September 2026, six months of bank statements with income sources, online application (CAN$150), biometrics (CAN$85), medical exam and police certificate when required; 7 pre-flight rules. The statement window feeds the expiry engine (31 days, a stricter reading of "the month you apply or the month before").
- `scripts/check-links.mjs`: every internal href/src in the export resolves (CI-gated); external URLs are classified ok/blocked/unreachable/broken.
- CI runs once per branch with cancel-in-progress.

### Chunk 12 · EU flight compensation + honest bot-blocking (2026-12-30)
- EU air passenger rights workflow from Your Europe: scope (within/from the EU, into the EU on EU airlines), evidence, written claim, extraordinary-circumstances burden of proof, national authority, courts; €250/€300/€400/€600 facts; 7 pre-flight rules; claim letter with an evidence request.
- Fetcher detects bot challenges (HTTP 202, WAF interstitials) instead of treating them as content; EUR-Lex is recorded as `bot_blocked_manual_check` and backs no quotes.
- Contradiction miner reports only cross-source disagreements (same-page context such as London vs outside-London rates is no longer flagged); 7 new pipeline tests.
- Parser: deterministic flight-claim intent ("my flight … was delayed/cancelled"); situation-specific intents weigh more in matching.

### Chunk 11 · Chevening + cycle-aware planning (2026-12-30)
- Chevening workflow, opportunity and 11 pre-flight rules from five chevening.org pages (eligibility, work experience, 2027/28 timeline, scholarships, Pakistan page); chevening.org timed out intermittently and was recovered by retries, not skipped.
- Schema: `cycle.status` (open/closed/rolling) with verbatim evidence, intake window and origin scope; `step.deadline` (official, cycle-scoped hard deadlines).
- Planner: a closed cycle moves a default-intake plan to the next intake and explains why (quote shown); a user-chosen date in a closed cycle is kept and flagged. Official deadlines bind the backward pass only for their intake (8 July 2027 unconditional offer), appear as timeline markers and export to `.ics`.
- Parser: named programmes imply a destination ("Chevening" → UK, "DAAD" → Germany); scholarships are only attached when the sentence asks for funding.

### Chunk 10 · UK Student visa corridor + opening windows (2026-12-30)
- New workflow from GOV.UK (student visa, TB test, Immigration Health Surcharge): CAS, TB certificate (6 months from x-ray), 28 consecutive days of funds ending within 31 days of applying (£1,570/month London, £1,203 elsewhere, up to 9 months), £558 fee, £776/year IHS, biometrics (£0–£76.50), ~3-week decision, no travel before the visa start date. 7 pre-flight rules.
- DAG engine: `opens_days_before_target` (e.g. "apply at most 6 months before the course") delays the forward pass, so the expiry analysis now warns that bank evidence gathered as early as possible is stale (32 days, limit 31) and says when to start holding funds.

### Chunk 9 · multilingual packs and RTL polish (2026-12-30)
- UI strings for all 10 locales (en, ur, ar, es, fr, tr, de, zh, pt, hi); Urdu and Arabic cover the new blueprint keys as well; untranslated keys fall back to English.
- Build-time content translations (`data/i18n/ur/`) for the German student visa and Pakistani degree-documents workflows, validated by the compiler against real step ids and rendered in workflow pages, the step drawer, constellation labels and narration, always marked "AI-translated" with the verbatim official text one click away.
- RTL fixes: Latin-first font stack with Naskh fallback, `unicode-bidi: plaintext` for untranslated Latin text, Arabic glyph fallback in monospace pills.

### Chunk 8 · offline vault, PWA and audio walkthrough (2026-12-30)
- Service worker stamped with the corpus version at build: network-first navigations, cache-first static chunks and engines (DuckDB, pdf.js, jsDelivr fallback), stale-while-revalidate data; corridor packs cached on request with progress over a MessageChannel.
- `/vault/`: offline readiness, storage estimate + persistence request, install prompt (with iOS instructions), corridor packs, on-device plan registry with QR beam of full progress, erase-all.
- Web manifest with SVG + PNG + maskable icons rendered by `scripts/icons.mjs`.
- Audio walkthrough adapted from Watermelon waveform-scrub: one bar cluster per step, drag/keyboard scrubbing (ARIA slider), narration in the selected register.

### Chunk 7 · cost engine, open data, MCP, freshness (2026-12-30)
- `/costs/`: DuckDB-Wasm (dev136) in the tab over six Parquet tables, self-hosted with jsDelivr fallback, six preset queries (cash before day one, official fees, unquantified costs, slowest steps, evidence density, source status), Ctrl+Enter.
- `/opportunities/`: verified coverage lines with verbatim quotes and cycle-marked deadlines.
- `packages/mcp-server`: stdio MCP server with search, get_workflow, plan, preflight, scan_document and list_contradictions; answers cite quote + URL + hash; local, file or remote-site data modes; stdio integration test.
- `.github/workflows/ci.yml` (gate, typecheck, lint, unit, build, E2E, pipeline tests) and `freshness.yml` (weekly re-fetch; one labelled issue listing changed sources and affected workflows).
- `/open-data/`: endpoint index, MCP client configs and a live freshness table.

### Chunk 6 · portal flight simulator (2026-12-30)
- Non-submitting rehearsal of the German Consular Services Portal (study): mission by province, passport (15-month validity, signature), admission, proof of funds (€11,904, provider verification login, Pakistani-university scholarships rejected), education documents the portal mislabels as optional, insurance.
- Each trap quotes the missions' guidance verbatim; formatting-only checks are labelled as non-official. Files are inspected for name and size only.
- New trap checks: `min_value`, `date_min_months_ahead`; pure evaluator in `@clearpath/synthesizer`.

### Chunk 5 · action packet & letter studio (2026-12-30)
- Six jurisdiction-aware templates: deposit return request (England & Wales, with protected/unknown/unprotected branches), UK late-payment notice (8% + base rate, £40/£70/£100 fixed sums), US health-plan internal appeal (expedited + parallel external review), US medical bill itemisation/No Surprises dispute, German university late-arrival request, German visa cover letter.
- Logic-less renderer (`{{#field=value}}` branches, placeholders, jurisdiction date style) and Zod schemas generated from template fields; react-hook-form validation; drafts autosave locally after hydration-safe restore; drawn signature kept in memory only; print/PDF with QR citations; .txt export.

### Chunk 4 · triple-layer Cmd+K search (2026-12-30)
- Palette (Watermelon command-search morph, full combobox/listbox semantics) now fuses three local layers: quick actions, Orama typo-tolerant BM25 and pre-computed concept vectors (reciprocal-rank fusion, "≈" badge for concept-only hits), plus Pagefind WASM full text over every page.
- `uv run clearpath embed`: model2vec static embeddings, relevance-pruned vocabulary, PCA 48-d, int8 quantised (175 KB gzip). `scripts/refresh-data.sh` runs verify → compile → Parquet → embed → check.
- Failed index loads are retried instead of cached; stale vectors are ignored safely.

### Chunk 3 · zero-upload Document X-Ray (2026-12-30)
- `@clearpath/redflag-engine`: pack auto-detection, presence/absence rules with `unless` windows and `requires` preconditions, jurisdiction filtering with law-over-guideline dedupe, duplicate medical line-item detection, pushback email drafting. Bounded patterns plus a 300 KB adversarial-input test (all packs < 1.5 s; actual ~16 ms).
- 59 rules across leases, freelance contracts, job offers, scholarship bonds, US insurance denials and US medical bills; law-backed rules cite GOV.UK (late payments, deposits), HealthCare.gov (180-day appeal window, parallel external review) and CMS (No Surprises Act, $400 estimate dispute). Fictional, labelled sample for each pack.
- `/xray/`: Web Worker scanning with timeout-and-respawn, pdf.js text extraction on-device (scanned PDFs reported honestly), merged severity highlights, click-to-locate, copyable pushback, missing-protections group.
- Playwright E2E + axe suite; contrast tokens retuned to pass WCAG AA; invalid `aria-controls` removed.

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
