"""Polite fetcher with a transparent fallback chain.

Order (first success wins, every attempt is recorded):
  1. httpx with an identifiable ClearPath UA
  2. httpx with a browser UA (some government WAFs reject unknown agents)
  3. Crawl4AI headless Chromium (JS-rendered pages), if the `crawl` extra is installed
  4. Reader proxy (for official sites geo-fenced from the build region)
Retries use exponential backoff on 429/5xx/timeouts. Raw bytes are cached under pipeline/.cache/raw/.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from urllib.parse import urlparse

import httpx

from ..config import (
    BLOCK_STATUSES,
    BROWSER_UA,
    MAX_RETRIES,
    PER_DOMAIN_INTERVAL_S,
    POLITE_UA,
    RAW_DIR,
    READER_PROXY,
    TIMEOUT_S,
)

_CHALLENGE_MARKERS = (
    b"awswaf",
    b"challenge-platform",
    b"cf-chl",
    b"just a moment",
    b"captcha",
    b"enable javascript and cookies",
    b"verify you are human",
)


def looks_like_challenge(status: int, content: bytes) -> bool:
    """Bot-protection interstitials: 202 responses, or tiny pages carrying known challenge markers."""
    if status == 202:
        return True
    head = content[:6000].lower()
    return len(content) < 20_000 and any(m in head for m in _CHALLENGE_MARKERS)


_UPSTREAM = re.compile(rb"Target URL returned error (\d{3})")


def proxied_upstream_status(content: bytes) -> int | None:
    """The reader proxy answers 200 even when the target refused it; it reports the real status in a warning line."""
    m = _UPSTREAM.search(content[:4000])
    return int(m.group(1)) if m else None


@dataclass
class Attempt:
    method: str
    status: int
    error: str | None = None


@dataclass
class FetchResult:
    url: str
    final_url: str | None
    status: int
    content: bytes
    content_type: str
    method: str
    attempts: list[Attempt] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300 and len(self.content) > 200 and not looks_like_challenge(self.status, self.content)

    @property
    def sha256(self) -> str | None:
        return hashlib.sha256(self.content).hexdigest() if self.content else None


class DomainThrottle:
    def __init__(self, interval: float = PER_DOMAIN_INTERVAL_S):
        self.interval = interval
        self._last: dict[str, float] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    async def wait(self, url: str) -> None:
        host = urlparse(url).netloc
        lock = self._locks.setdefault(host, asyncio.Lock())
        async with lock:
            delta = time.monotonic() - self._last.get(host, 0.0)
            if delta < self.interval:
                await asyncio.sleep(self.interval - delta)
            self._last[host] = time.monotonic()


_throttle = DomainThrottle()


async def _httpx_get(client: httpx.AsyncClient, url: str, ua: str) -> httpx.Response:
    delay = 1.0
    last_exc: Exception | None = None
    for attempt in range(MAX_RETRIES):
        await _throttle.wait(url)
        try:
            r = await client.get(url, headers={"User-Agent": ua, "Accept-Language": "en,de;q=0.8", "Accept": "text/html,application/pdf,*/*"})
            if r.status_code in (429, 500, 502, 503, 504) and attempt < MAX_RETRIES - 1:
                retry_after = r.headers.get("retry-after")
                wait = float(retry_after) if retry_after and retry_after.isdigit() else delay
                await asyncio.sleep(min(wait, 30))
                delay *= 2
                continue
            return r
        except (httpx.TimeoutException, httpx.TransportError) as e:  # network-level failure: back off and retry
            last_exc = e
            if attempt < MAX_RETRIES - 1:
                await asyncio.sleep(delay)
                delay *= 2
    raise last_exc or RuntimeError("fetch failed")


async def _crawl4ai_get(url: str) -> tuple[int, bytes, str] | None:
    try:
        from crawl4ai import AsyncWebCrawler  # type: ignore[import-not-found]
    except Exception:
        return None
    try:
        async with AsyncWebCrawler() as crawler:
            res = await crawler.arun(url=url)
            html = (getattr(res, "html", None) or "").encode("utf-8")
            status = int(getattr(res, "status_code", 0) or (200 if html else 0))
            return status, html, "text/html; rendered=crawl4ai"
    except Exception:
        return None


async def fetch(url: str, mirrors: list[str] | None = None, allow_proxy: bool = True) -> FetchResult:
    attempts: list[Attempt] = []
    candidates = [url, *(mirrors or [])]
    async with httpx.AsyncClient(follow_redirects=True, timeout=TIMEOUT_S, http2=False) as client:
        for target in candidates:
            for method, ua in (("httpx", POLITE_UA), ("httpx_browser_ua", BROWSER_UA)):
                try:
                    r = await _httpx_get(client, target, ua)
                except Exception as e:  # noqa: BLE001 - recorded, then next strategy
                    attempts.append(Attempt(method, 0, type(e).__name__))
                    continue
                challenged = looks_like_challenge(r.status_code, r.content)
                attempts.append(Attempt(method, r.status_code, "challenge" if challenged else None))
                if 200 <= r.status_code < 300 and len(r.content) > 200 and not challenged:
                    return FetchResult(url, str(r.url), r.status_code, r.content, r.headers.get("content-type", ""), method, attempts)
                if r.status_code not in BLOCK_STATUSES and not challenged:
                    break  # a real 404/410 etc.: browser UA will not help
            rendered = await _crawl4ai_get(target)
            if rendered:
                status, body, ctype = rendered
                challenged = looks_like_challenge(status, body)
                attempts.append(Attempt("crawl4ai", status, "challenge" if challenged else None))
                if 200 <= status < 300 and len(body) > 500 and not challenged:
                    return FetchResult(url, target, status, body, ctype, "crawl4ai", attempts)
        if allow_proxy:
            try:
                await _throttle.wait(READER_PROXY)
                r = await client.get(READER_PROXY + url, headers={"User-Agent": POLITE_UA}, timeout=90)
                upstream = proxied_upstream_status(r.content)
                blocked_upstream = upstream is not None and (upstream in BLOCK_STATUSES or looks_like_challenge(200, r.content))
                attempts.append(Attempt("reader_proxy", upstream or r.status_code, "challenge" if blocked_upstream else None))
                if r.status_code == 200 and not blocked_upstream and len(r.content) > 500 and b"Markdown Content:" in r.content:
                    return FetchResult(url, url, 200, r.content, "text/markdown; via=reader_proxy", "reader_proxy", attempts)
            except Exception as e:  # noqa: BLE001
                attempts.append(Attempt("reader_proxy", 0, type(e).__name__))
    # report the most informative status: a block/challenge beats a later proxy failure
    blocked = next((a.status for a in attempts if a.status in BLOCK_STATUSES or a.error == "challenge"), None)
    final_status = blocked or next((a.status for a in reversed(attempts) if a.status), 0)
    return FetchResult(url, None, final_status, b"", "", attempts[-1].method if attempts else "none", attempts)


def cache_paths(source_id: str) -> tuple[Path, Path]:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    return RAW_DIR / f"{source_id}.bin", RAW_DIR / f"{source_id}.meta.json"


def save_cache(source_id: str, res: FetchResult) -> None:
    body, meta = cache_paths(source_id)
    body.write_bytes(res.content)
    m = asdict(res)
    m.pop("content")
    meta.write_text(json.dumps(m, indent=2))
