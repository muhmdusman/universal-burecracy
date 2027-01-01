"""Self-healing freshness monitor.

Compares the normalised-text hash of every official source with the manifest captured at verification time.
A changed hash means the official page changed: the GitHub Action opens an issue listing the affected workflows
so a maintainer (or agent) re-verifies the quotes. Text hashes ignore markup churn, so issues mean real wording changes.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
from datetime import UTC, datetime

from .config import FRESHNESS_PATH, LEDGER_PATH
from .crawl.fetcher import fetch
from .parse.extract import to_text
from .verify.normalize import normalize
from .verify.quotes import collect_quotes, load_sources


def write_manifest_from_ledger() -> int:
    ledger = json.loads(LEDGER_PATH.read_text())
    quotes = collect_quotes()
    used_by: dict[str, set[str]] = {}
    for q in quotes:
        used_by.setdefault(q.source_id, set()).add(q.where.split("#", 1)[0])
    entries = {
        e["source_id"]: {
            "url": e["url"],
            "text_sha256": e.get("text_sha256"),
            "sha256": e.get("sha256"),
            "verified_at": e["retrieved_at"],
            "status": e["verification_status"],
            "used_by": sorted(used_by.get(e["source_id"], set())),
        }
        for e in ledger["entries"]
    }
    FRESHNESS_PATH.write_text(json.dumps({"generated_at": ledger["generated_at"], "sources": entries}, indent=2) + "\n")
    return len(entries)


async def check() -> list[dict]:
    manifest = json.loads(FRESHNESS_PATH.read_text())["sources"]
    sources = load_sources()
    changed: list[dict] = []
    sem = asyncio.Semaphore(6)

    async def one(sid: str, info: dict) -> None:
        if sid not in sources or not info.get("text_sha256"):
            return
        async with sem:
            res = await fetch(info["url"], allow_proxy=True)
        if not res.ok:
            changed.append({"source_id": sid, "url": info["url"], "change": "unreachable", "http_status": res.status, "used_by": info["used_by"]})
            return
        text, _ = to_text(res.content, res.content_type)
        h = hashlib.sha256(normalize(text).encode()).hexdigest()
        if h != info["text_sha256"]:
            changed.append(
                {
                    "source_id": sid,
                    "url": info["url"],
                    "change": "text_changed",
                    "old": info["text_sha256"][:12],
                    "new": h[:12],
                    "used_by": info["used_by"],
                }
            )

    await asyncio.gather(*[one(s, i) for s, i in manifest.items()])
    stamp = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    return [dict(c, checked_at=stamp) for c in sorted(changed, key=lambda c: c["source_id"])]
