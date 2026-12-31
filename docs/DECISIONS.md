# Architecture Decision Records

Each entry: **Context**, **Decision**, **Consequence**. Newest at the bottom.

---

### ADR-001 · Build environment (2026-12-30)
- **Context:** Sandbox has Node 24.24, pnpm 12.28, Python 3.11 (3.10–3.14 via pyenv), uv 0.13, gh 2.95, 8 vCPU / 30 GB RAM, open internet; no Docker (podman stub); `~/.config` and `~/.local/share` are read-only.
- **Decision:** Use pnpm workspaces + uv; route XDG dirs to a scratch folder outside the repo; pin the pnpm store outside the repo.
- **Consequence:** No containerised crawlers; Crawl4AI/Docling run as plain Python packages with graceful fallbacks.

### ADR-002 · Branch policy (2026-12-30)
- **Context:** The brief says `git push origin main`; the sandbox's operator policy forbids committing directly to `main`.
- **Decision:** All work is pushed continuously to `feat/clearpath`, with a draft PR into `main` updated on every chunk.
- **Consequence:** Nothing sits unpushed; the owner lands it on `main` by merging the PR.

### ADR-003 · License (2026-12-30)
- **Context:** The repo's initial commit shipped Apache-2.0; the owner asked for MIT.
- **Decision:** Replace `LICENSE` with MIT (copyright "muhmdusman and ClearPath contributors").
- **Consequence:** Code and compiled data are MIT; third-party official texts quoted as evidence remain their publishers' and are quoted for verification.

### ADR-004 · Next.js 16.5.3 instead of 16.5.2 (2026-12-30)
- **Context:** The brief names 16.5.2 (2026-12-15); npm `latest` is 16.5.3 (2026-12-17), a later patch on the same line.
- **Decision:** Pin `next@16.5.3` + React 19.3.1, created with `create-next-app@16.5.3`.
- **Consequence:** Includes every 16.5.2 fix; same APIs.

### ADR-005 · Static export settings (2026-12-30)
- **Context:** Next 16.5 docs: Cache Components and Partial Prefetching are not supported with `output: "export"`.
- **Decision:** `output: "export"`, `trailingSlash: true`, `images.unoptimized`, `cacheComponents`/`partialPrefetching` removed.
- **Consequence:** `apps/web/out/` is a fully self-contained static site; no server features (no route handlers relying on Request, no server actions).

### ADR-006 · Source-first internal packages (2026-12-30)
- **Context:** Packages are consumed by Next (bundler), Vitest, Node scripts and the MCP server.
- **Decision:** Packages export `src/index.ts` directly, imports use explicit `.ts` extensions (`allowImportingTsExtensions`), Next uses `transpilePackages`.
- **Consequence:** No package build step; Node 24 runs scripts with native type stripping (erasable TS syntax only, no enums/namespaces).

### ADR-007 · Watermelon UI integration (2026-12-30)
- **Context:** Watermelon MCP (`mcp.watermelon.sh/mcp`, streamable HTTP, no key) returns install commands without `/r/` that 404; `registry.watermelon.sh/r/<slug>.json` returns 200, including `-base` variants.
- **Decision:** Install through `shadcn@4.24.1 add https://registry.watermelon.sh/r/<slug>-base.json`; keep vendored sources verbatim in `src/components/watermelon/` (lint-ignored) and build adapted, accessible, linted copies elsewhere.
- **Consequence:** Installed: command-search, fluid-tabs, continuous-tabs, switch-mode, waveform-scrub (all `-base`).

### ADR-008 · No legacy framer-motion (2026-12-30)
- **Context:** `waveform-scrub-base` imports `framer-motion`.
- **Decision:** Port it to `motion/react` (motion 15) and convert `hsl(var(--x))` to `color-mix(in oklch, …)` to match oklch tokens.
- **Consequence:** One animation library in the bundle.

### ADR-009 · Theming (2026-12-30)
- **Context:** Watermelon `switch-mode-base` depends on `next-themes`; we need flash-free class-based dark mode on a static site.
- **Decision:** `next-themes` (`attribute="class"`, light default) + Tailwind v4 `@custom-variant dark`; shadcn token names in oklch.
- **Consequence:** Watermelon `-base` components inherit ClearPath tokens without edits.

### ADR-010 · DuckDB-Wasm version and hosting (2026-12-30)
- **Context:** npm `latest` = 1.33.1-dev57.0 (Jun 2026) lags `next` = 1.33.1-dev136.0 (2026-12-14). The base wasm is 33.7 MB; Cloudflare Pages caps files at 25 MiB.
- **Decision:** Pin dev136.0; copy `duckdb-base.wasm` + worker into `public/duckdb/` at prebuild (gitignored); runtime falls back to jsDelivr; `CLEARPATH_DUCKDB=cdn` skips self-hosting.
- **Consequence:** Works offline when self-hosted and deploys to size-limited hosts with one env var.

### ADR-011 · Client-side locale, not a `[locale]` route segment (2026-12-30)
- **Context:** 10 locales × every page would multiply the static export and complicate deep links and QR beams.
- **Decision:** One prerendered page set; locale held in an external store + `localStorage`; an inline head script sets `lang`/`dir` before paint.
- **Consequence:** No RTL flash; English is the prerendered/SEO language; translations are lazy-loaded chunks.

### ADR-012 · Grounding model: "the build agent extracts, the pipeline verifies" (2026-12-30)
- **Context:** Zero runtime LLM; every fact needs a verbatim quote.
- **Decision:** Claims are authored at build time with verbatim quotes; `pipeline/verify` re-fetches every source, hashes it (SHA-256), normalises text and mechanically checks each quote; failures block publishing or mark the source honestly (`bot_blocked_manual_check`, `quote_mismatch`).
- **Consequence:** Nothing ungrounded reaches the UI; verification is reproducible by anyone with `uv run`.

### ADR-013 · Planning defaults (2026-12-30)
- **Context:** Users need latest-safe start dates, not optimistic ones.
- **Decision:** Scheduler defaults to "safe" mode (max processing time per step); typical/optimistic are opt-in.
- **Consequence:** Dates skew early; slack is shown so users can see where they have room.

### ADR-014 · "Safe" planning = typical × 1.5, capped at max (2026-12-30)
- **Context:** Summing every step's worst-case duration along a 14-step chain produced "425 days behind" for a plan that is merely tight; maxima rarely coincide.
- **Decision:** Safe mode plans each step at `min(max, max(min, typical × 1.5))`; typical and optimistic stay available; the per-step min–max range is still shown.
- **Consequence:** Safe dates stay conservative without being absurd; ADR-013's default (safe) is kept with this definition.

### ADR-015 · Only evidence-backed edges between workflows (2026-12-30)
- **Context:** An EMJM→HEC-attestation dependency felt plausible but no official source states it.
- **Decision:** Cross-workflow `depends_on` edges must reflect a documented requirement; plausible-but-unsourced couplings are left out (the workflows run in parallel instead).
- **Consequence:** Critical paths are shorter and defensible; the German visa's admission step now models receiving the letter, with the application time upstream.

### ADR-016 · Reader-proxy fallback for geo-fenced official sites (2026-12-30)
- **Context:** hec.gov.pk and mofa.gov.pk time out from the build region; the Wayback Machine rate-limits automated lookups (HTTP 429).
- **Decision:** Last fallback in the fetch chain is a public reader proxy (r.jina.ai); the ledger records `fetch_method: reader_proxy`, the hash of what was received, and confidence 0.8; the UI marks these "verified via fallback fetch".
- **Consequence:** HEC's e-attestation page is verified (21 quotes) instead of silently dropped; MOFA pages render no body text through any route and are not used as evidence.

### ADR-017 · Short quotes only (2026-12-30)
- **Context:** Evidence must be verifiable without reproducing official pages wholesale.
- **Decision:** `Evidence.quote` is capped at 30 words (schema-enforced); long rules are split into several short quotes.
- **Consequence:** Quotes stay precise anchors; the source link carries the full context.

### ADR-018 · Lexicon compiled into single regexes (2026-12-30)
- **Context:** The goal parser runs on every keystroke; building ~500 RegExp objects per call cost 5.2 ms.
- **Decision:** Country, intent and field lexicons compile once into longest-first alternation regexes with lookup maps.
- **Consequence:** 0.027 ms per parse (≈190× faster); end-to-end parse + plan measured at ~16 ms cold in the browser, under 1 ms warm.

### ADR-019 · Semantic search without a runtime model (2026-12-30)
- **Context:** "Pre-computed semantic vector search" must answer arbitrary queries with no model in the browser and no API.
- **Decision:** Build time: model2vec static embeddings (potion-base-8M) encode documents and a relevance-pruned vocabulary (3.4k words), PCA to 48 dims, int8 + base64 (259 KB, 175 KB gzip). Query time: sum word vectors, cosine against document vectors, fused with Orama's typo-tolerant ranking by reciprocal-rank fusion; Pagefind adds full-page text.
- **Consequence:** "sperrkonto money" finds the blocked-account rules and "apostile" (typo) finds apostille, fully offline; the index loads only when the palette opens and degrades gracefully if stale.

### ADR-020 · Cycle-aware planning (2026-12-30)
- **Context:** Chevening's Pakistan page says applications are closed; planning a 2027 intake as if it were open would be wrong.
- **Decision:** Workflows carry `cycle.status` with a verbatim quote, the intake window it covers and the origins it was verified for. Default (inferred) targets in a closed cycle move to the next intake with an explanation; user-chosen targets are kept and flagged. Official step deadlines are cycle-scoped and bind only plans in their intake.
- **Consequence:** Plans never silently target a closed round; intake windows that ClearPath maps (not published) are labelled as such in `cycle.note`.

### ADR-021 · Purpose filter: study vs work (2026-12-30)
- **Context:** "Find a job in Germany" scored the German student visa through the shared destination and the generic `work → visa` mapping.
- **Decision:** Goals and workflows each get a purpose (study from masters/PhD/scholarship/study-abroad intents or `student` tags and admission/scholarship categories; work from the `work` intent, tag or category). A mismatch excludes the workflow before scoring. `work` maps only to the `work` category. Prerequisites are declared with `requires_workflows` and added when their corridor fits the goal.
- **Consequence:** Job-seeker plans contain the Opportunity Card and degree attestation only; student plans never contain a work visa. Removing a prerequisite in the workspace is respected.

### ADR-022 · Crawl4AI through the system Node (2026-12-30)
- **Context:** Playwright's bundled Node driver needs `libatomic.so.1`, which the sandbox lacks, and `~/.crawl4ai` is read-only.
- **Decision:** `PLAYWRIGHT_NODEJS_PATH` points the Python driver at the system Node 24 and `CRAWL4_AI_BASE_DIRECTORY` moves Crawl4AI's state to a writable cache. Rendered pages pass through the same challenge detector as direct fetches.
- **Consequence:** JavaScript-rendered official pages can be verified when they render; sites that serve challenges or empty shells (State Department, Make it in Germany) stay `bot_blocked_manual_check` instead of producing quotes from an interstitial.

### ADR-023 · Competing routes are alternatives, not a bundle (2026-12-30)
- **Context:** "Work in Germany" matched both the Opportunity Card and the Blue Card; the planner merged them into one plan with two visas.
- **Decision:** Workflows declare symmetric `alternatives` (compiler-checked). The assembler keeps the route the user picked, else the best score, and returns the others as `otherRoutes`; declared alternatives of a kept route are offered even when the sentence did not match them. The choice is stored per plan on the device.
- **Consequence:** One plan never schedules two competing visas, and the other route stays one click away.

### ADR-024 · Optional dead ends never drive a plan (2026-12-30)
- **Context:** Optional sinks ("only if applicable" practice licence, ADR escalation, small-claims court) set the ASAP finish date and, in the backward pass, pulled their prerequisites earlier.
- **Decision:** Optional steps without dependents are still scheduled and drawn, but they are ignored for prerequisites' latest finish, minimum slack, start-by, feasibility, the critical path and the projected finish. Optional steps that feed other steps keep full weight.
- **Consequence:** The Blue Card plan finishes when the visa appointment does; the licence step shows as late only if it applies.

### ADR-025 · Headline currency is the destination's (2026-12-30)
- **Context:** Totals were ordered by raw magnitude across currencies, so PKR 6,000 (about €19) outranked €75.
- **Decision:** `headlineCurrency` picks the currency most cost lines use in workflows run by the destination's authorities; the cost summary lists it first. No exchange rates are applied anywhere.
- **Consequence:** The "cash needed" stat shows the destination currency; other currencies follow as separate totals.

### ADR-026 · Post-study goals are work goals (2026-12-31)
- **Context:** "Finishing my MSc, want the graduate route" carried masters and study intents, so the purpose filter treated it as a study goal and the corridor rules added a Student visa and degree attestation.
- **Decision:** A `post_study` intent marks staying on after a course. It sets the goal's purpose to work, makes study intents context only when scoring, skips the corridor rules that add visa/documents, plans ASAP unless a date is given, and attaches no scholarships.
- **Consequence:** Graduate-visa plans contain only the steps GOV.UK lists for people already in the UK.

### ADR-027 · Verification dates come from the ledger (2026-12-31)
- **Context:** `last_verified` was typed by hand, and a run that crossed midnight left new records a day off their real snapshot dates.
- **Decision:** The compiler publishes `last_verified` as the oldest snapshot date behind each workflow, pre-flight pack and opportunity. An authored date later than that fails the build.
- **Consequence:** The UI never claims more freshness than the snapshots support, and re-verification updates dates without editing data files.

