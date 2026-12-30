#!/usr/bin/env bash
# Full data refresh: re-verify every source, compile, emit Parquet and the semantic search layer.
#   bash scripts/refresh-data.sh            (network: re-fetches every source)
#   OFFLINE=1 bash scripts/refresh-data.sh  (uses cached snapshots)
set -euo pipefail
cd "$(dirname "$0")/.."
( cd pipeline && uv run clearpath verify ${OFFLINE:+--offline} )
node scripts/compile-data.ts
( cd pipeline && uv run clearpath parquet && uv run --extra embed clearpath embed )
node scripts/compile-data.ts --check
echo "data refreshed"
