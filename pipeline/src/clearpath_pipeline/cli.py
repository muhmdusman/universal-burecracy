"""clearpath CLI: build-time compiler stages."""

from __future__ import annotations

import asyncio
import json

import typer
from rich.console import Console

app = typer.Typer(add_completion=False, help="ClearPath build-time compiler (discover, verify, mine, parquet, freshness).")
console = Console()


@app.command()
def discover(tier: int | None = typer.Option(None, help="Only print this tier's search wave.")) -> None:
    """Print the search waves used to seed new sources (reviewed before entering data/sources.json)."""
    from .discovery.seeds import plan
    from .verify.quotes import collect_quotes, load_sources

    for t, queries in plan(tier).items():
        console.print(f"[bold]Tier {t}[/]")
        for q in queries:
            console.print(f"  · {q}")
    sources = load_sources()
    used = {q.source_id for q in collect_quotes()}
    unused = sorted(set(sources) - used)
    console.print(f"\n{len(sources)} sources registered, {len(used)} referenced by evidence, {len(unused)} unreferenced")
    for u in unused:
        console.print(f"  [yellow]unreferenced[/] {u}")


@app.command()
def verify(
    offline: bool = typer.Option(False, help="Use cached snapshots only (no network)."),
    only: list[str] = typer.Option(None, help="Verify only these source ids (merges into the existing ledger)."),
    strict: bool = typer.Option(True, help="Exit non-zero when any official quote is missing."),
) -> None:
    """Fetch every source, SHA-256 it, check every verbatim quote, write state/sources_ledger.json."""
    from .freshness import write_manifest_from_ledger
    from .verify.quotes import report, verify_all

    ledger = asyncio.run(verify_all(offline=offline, only=set(only) if only else None))
    bad = report(ledger)
    n = write_manifest_from_ledger()
    console.print(f"freshness manifest: {n} sources")
    if strict and bad:
        console.print(f"[red]{bad} official quote(s) not found verbatim[/]")
        raise typer.Exit(1)


@app.command()
def mine() -> None:
    """Extract numeric facts across snapshots and write contradiction candidates for review."""
    from .verify.mine import mine as run

    out = run()
    console.print(
        f"{out['facts_extracted']} facts, {len(out['candidates'])} attribute conflicts, {len(out['exchange_rate_flags'])} exchange-rate flags"
    )
    for c in out["candidates"]:
        console.print(f"  · {c['attribute']} [{c['currency']}]: {c['values']} in {c['sources']}")
    for f in out["exchange_rate_flags"]:
        console.print(f"  · {f['issue']}: {f['min']}–{f['max']}")


@app.command()
def parquet() -> None:
    """Write Parquet tables for DuckDB-Wasm from apps/web/public/data/corpus.json."""
    from .compile.parquet import build

    counts = build()
    console.print(json.dumps(counts))


@app.command()
def embed() -> None:
    """Pre-compute the semantic search layer (static word + document vectors) into apps/web/public/data/semantic.json."""
    from .compile.embed import build

    console.print(json.dumps(build()))


@app.command()
def freshness(output: str = typer.Option("", help="Write changes as JSON to this path.")) -> None:
    """Re-fetch official sources and report pages whose normalised text changed since verification."""
    from .freshness import check

    changes = asyncio.run(check())
    for c in changes:
        console.print(f"[yellow]{c['change']}[/] {c['source_id']} {c['url']}")
    if output:
        with open(output, "w") as f:
            json.dump(changes, f, indent=2)
    console.print(f"{len(changes)} change(s)")


if __name__ == "__main__":
    app()
