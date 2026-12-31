"""Adversarial verification: every evidence quote must appear verbatim in a fresh snapshot of its source."""

from __future__ import annotations

import asyncio
import hashlib
import json
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from rich.console import Console

from ..config import DATA_DIR, LEDGER_PATH, METHOD_CONFIDENCE, TEXT_DIR
from ..crawl.fetcher import FetchResult, cache_paths, fetch, save_cache
from ..models import Ledger, LedgerEntry, QuoteFailure, QuoteRef, Source
from ..parse.extract import to_text
from .normalize import find_quote, normalize, quote_hash

console = Console()


def load_sources() -> dict[str, Source]:
    raw = json.loads((DATA_DIR / "sources.json").read_text())
    out: dict[str, Source] = {}
    for item in raw:
        s = Source.model_validate(item)
        if s.id in out:
            raise ValueError(f"duplicate source id {s.id}")
        out[s.id] = s
    return out


def _walk(node: Any, path: str, file: str, acc: list[QuoteRef]) -> None:
    if isinstance(node, dict):
        if isinstance(node.get("source_id"), str) and isinstance(node.get("quote"), str):
            acc.append(QuoteRef(source_id=node["source_id"], quote=node["quote"], where=f"{file}#{path}"))
        for k, v in node.items():
            _walk(v, f"{path}/{k}", file, acc)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            _walk(v, f"{path}/{i}", file, acc)


def collect_quotes() -> list[QuoteRef]:
    acc: list[QuoteRef] = []
    for f in sorted(DATA_DIR.rglob("*.json")):
        if f.name in ("sources.json", "freshness_manifest.json"):
            continue
        rel = str(f.relative_to(DATA_DIR))
        _walk(json.loads(f.read_text()), "", rel, acc)
    return acc


def _load_cached(source_id: str) -> FetchResult | None:
    body, meta = cache_paths(source_id)
    if not (body.exists() and meta.exists()):
        return None
    m = json.loads(meta.read_text())
    return FetchResult(
        url=m["url"],
        final_url=m.get("final_url"),
        status=m["status"],
        content=body.read_bytes(),
        content_type=m.get("content_type", ""),
        method=m.get("method", "cache"),
        attempts=[],
    )


async def _verify_source(src: Source, quotes: list[QuoteRef], offline: bool, sem: asyncio.Semaphore) -> LedgerEntry:
    async with sem:
        res = _load_cached(src.id) if offline else None
        if res is None:
            res = await fetch(str(src.url), [str(m) for m in (src.mirrors or [])])
            if res.ok:
                save_cache(src.id, res)
    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    if not res.ok:
        blocked = res.status in (202, 401, 403, 406, 429, 451, 503) or any(a.error == "challenge" for a in res.attempts)
        status = "bot_blocked_manual_check" if blocked else "unreachable"
        return LedgerEntry(
            source_id=src.id,
            url=str(src.url),
            final_url=res.final_url,
            http_status=res.status,
            sha256=None,
            retrieved_at=now,
            bytes=0,
            content_type=res.content_type or None,
            fetch_method=res.method,
            verification_status=status,
            confidence=0.0,
            quotes_checked=len(quotes),
            quotes_verified=0,
            failures=[QuoteFailure(quote=q.quote, where=q.where) for q in quotes],
        )
    text, engine = to_text(res.content, res.content_type, prefer_docling=src.format == "pdf")
    norm = normalize(text)
    TEXT_DIR.mkdir(parents=True, exist_ok=True)
    (TEXT_DIR / f"{src.id}.txt").write_text(norm)
    found: list[str] = []
    failures: list[QuoteFailure] = []
    casefold_hits = 0
    for q in quotes:
        mode = find_quote(norm, q.quote)
        if mode:
            found.append(quote_hash(q.quote))
            casefold_hits += mode == "casefold"
        else:
            failures.append(QuoteFailure(quote=q.quote, where=q.where))
    n = len(quotes)
    frac = (len(found) / n) if n else 1.0
    base = METHOD_CONFIDENCE.get(res.method, 0.7) * (0.97 if casefold_hits else 1.0)
    if n and len(found) == n:
        status = "verified"
    elif n:
        status = "quote_mismatch"
    else:
        status = "verified"  # source reachable, no quotes yet (liveness only)
    return LedgerEntry(
        source_id=src.id,
        url=str(src.url),
        final_url=res.final_url,
        http_status=res.status,
        sha256=res.sha256,
        text_sha256=hashlib.sha256(norm.encode()).hexdigest(),
        retrieved_at=now,
        bytes=len(res.content),
        content_type=f"{res.content_type}; parsed={engine}",
        fetch_method=res.method,
        verification_status=status,
        confidence=round(base * frac, 3),
        quotes_checked=n,
        quotes_verified=len(found),
        verified_quotes=sorted(set(found)),
        failures=failures,
    )


async def verify_all(offline: bool = False, only: set[str] | None = None, concurrency: int = 6) -> Ledger:
    sources = load_sources()
    quotes = collect_quotes()
    unknown = sorted({q.source_id for q in quotes if q.source_id not in sources})
    if unknown:
        raise SystemExit(f"Evidence references unknown source ids: {', '.join(unknown)}")
    by_source: dict[str, list[QuoteRef]] = defaultdict(list)
    for q in quotes:
        by_source[q.source_id].append(q)
    targets = [s for s in sources.values() if not only or s.id in only]
    sem = asyncio.Semaphore(concurrency)
    entries = await asyncio.gather(*[_verify_source(s, by_source.get(s.id, []), offline, sem) for s in targets])

    previous: dict[str, LedgerEntry] = {}
    if only and LEDGER_PATH.exists():
        for e in json.loads(LEDGER_PATH.read_text()).get("entries", []):
            previous[e["source_id"]] = LedgerEntry.model_validate(e)
    merged = {**previous, **{e.source_id: e for e in entries}}
    ledger = Ledger(
        generated_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        entries=sorted(merged.values(), key=lambda e: e.source_id),
    )
    LEDGER_PATH.write_text(json.dumps(ledger.model_dump(mode="json"), indent=2, ensure_ascii=False) + "\n")
    return ledger


def report(ledger: Ledger) -> int:
    """Print a summary; return the number of official quote failures (non-zero fails CI)."""
    sources = load_sources()
    bad = 0
    for e in ledger.entries:
        colour = {"verified": "green", "quote_mismatch": "red", "bot_blocked_manual_check": "yellow", "unreachable": "yellow"}.get(
            e.verification_status, "white"
        )
        console.print(
            f"[{colour}]{e.verification_status:<26}[/] {e.source_id:<44} {e.http_status:>3} {e.fetch_method:<17} "
            f"quotes {e.quotes_verified}/{e.quotes_checked} conf {e.confidence:.2f}"
        )
        if e.verification_status == "quote_mismatch":
            for f in e.failures:
                console.print(f"    [red]missing[/] {f.where}: “{f.quote[:110]}”")
            if sources.get(e.source_id) and sources[e.source_id].kind == "official":
                bad += len(e.failures)
    total_q = sum(e.quotes_checked for e in ledger.entries)
    ok_q = sum(e.quotes_verified for e in ledger.entries)
    console.print(f"\n[bold]{ok_q}/{total_q} quotes verified across {len(ledger.entries)} sources[/]")
    return bad


def write_text_snapshot_index(path: Path) -> None:  # pragma: no cover - debugging helper
    path.write_text("\n".join(p.name for p in sorted(TEXT_DIR.glob("*.txt"))))
