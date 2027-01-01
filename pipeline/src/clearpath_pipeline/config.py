"""Paths and crawler policy."""

from __future__ import annotations

from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = PIPELINE_DIR.parent
DATA_DIR = REPO_ROOT / "data"
STATE_DIR = REPO_ROOT / "state"
CACHE_DIR = PIPELINE_DIR / ".cache"
RAW_DIR = CACHE_DIR / "raw"
TEXT_DIR = CACHE_DIR / "text"
WEB_PUBLIC = REPO_ROOT / "apps" / "web" / "public"
LEDGER_PATH = STATE_DIR / "sources_ledger.json"
QUEUE_PATH = STATE_DIR / "queue.json"
FRESHNESS_PATH = DATA_DIR / "freshness_manifest.json"

# Honest, identifiable UA first; a browser UA is only a fallback for WAFs that reject unknown agents.
POLITE_UA = "ClearPathVerifier/0.1 (+https://github.com/muhmdusman/universal-burecracy; build-time quote verification)"
BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

# Politeness: at most one request per domain per this many seconds.
PER_DOMAIN_INTERVAL_S = 1.5
MAX_RETRIES = 4
TIMEOUT_S = 40.0

# Optional reader proxy used when an official site is unreachable from the build region (geo-fenced).
# Recorded transparently as fetch_method="reader_proxy" with lower confidence.
READER_PROXY = "https://r.jina.ai/"

# Confidence by fetch method (multiplied by the fraction of quotes found).
METHOD_CONFIDENCE = {
    "httpx": 1.0,
    "httpx_browser_ua": 0.95,
    "crawl4ai": 0.9,
    "reader_proxy": 0.8,
}

# 202 is what several WAFs (e.g. AWS WAF on EUR-Lex) return with a JavaScript challenge instead of content.
BLOCK_STATUSES = {202, 401, 403, 406, 429, 451, 503}
