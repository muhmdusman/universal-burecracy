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
