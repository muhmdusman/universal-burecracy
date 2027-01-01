# ClearPath pipeline

Build-time compiler. Nothing here runs in production; it produces verified, hashed artifacts that the static site ships.

```bash
uv sync                      # core (httpx, selectolax, trafilatura, pypdf, pyarrow, duckdb)
uv sync --extra crawl        # + Crawl4AI (JS rendering / stealth fallback)
uv sync --extra docling      # + Docling (layout-aware PDF/DOCX/XLSX parsing, OCR)

uv run clearpath discover    # print/extend seed URLs per corpus tier
uv run clearpath verify      # fetch every source, SHA-256 it, check every verbatim quote, write state/sources_ledger.json
uv run clearpath mine        # numeric fact extraction across sources -> contradiction candidates
uv run clearpath parquet     # emit Parquet tables from the compiled corpus for DuckDB-Wasm
uv run clearpath freshness   # compare live hashes with data/freshness_manifest.json (used by CI)
```

Stages: `discovery/` → `crawl/` → `parse/` → `verify/` → `distill/` → `compile/`.
Raw snapshots are cached under `pipeline/.cache/` (gitignored); only hashes, statuses and normalised quotes are committed.
