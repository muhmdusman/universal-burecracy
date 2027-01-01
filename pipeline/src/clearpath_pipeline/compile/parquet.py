"""Emit compact Parquet tables for DuckDB-Wasm from the compiled corpus (apps/web/public/data/corpus.json)."""

from __future__ import annotations

import json

import pyarrow as pa
import pyarrow.parquet as pq

from ..config import WEB_PUBLIC


def build() -> dict[str, int]:
    corpus = json.loads((WEB_PUBLIC / "data" / "corpus.json").read_text())
    out_dir = WEB_PUBLIC / "data" / "parquet"
    out_dir.mkdir(parents=True, exist_ok=True)
    ledger = corpus.get("ledger", {})

    workflows, steps, costs, facts, sources, opps = [], [], [], [], [], []
    for w in corpus["workflows"]:
        workflows.append(
            {
                "workflow_id": w["id"],
                "title": w["title"],
                "category": w["category"],
                "jurisdictions": ",".join(w["jurisdictions"]),
                "origins": ",".join(w["origins"]),
                "destinations": ",".join(w["destinations"]),
                "steps": len(w["steps"]),
                "last_verified": w["last_verified"],
            }
        )
        for i, s in enumerate(w["steps"]):
            steps.append(
                {
                    "workflow_id": w["id"],
                    "step_id": s["id"],
                    "ordinal": i,
                    "title": s["title"],
                    "kind": s["kind"],
                    "lane": s["lane"],
                    "min_days": s["duration_days"]["min"],
                    "typical_days": s["duration_days"]["typical"],
                    "max_days": s["duration_days"]["max"],
                    "duration_basis": s["duration_basis"],
                    "depends_on": ",".join(s.get("depends_on", [])),
                    "evidence_count": len(s["evidence"]),
                }
            )
        for c in w.get("costs", []):
            amt = c.get("amount") or {}
            costs.append(
                {
                    "workflow_id": w["id"],
                    "cost_id": c["id"],
                    "label": c["label"],
                    "category": c["category"],
                    "min_amount": float(amt["min"]) if amt else None,
                    "max_amount": float(amt["max"]) if amt else None,
                    "currency": amt.get("currency"),
                    "conditional": bool(c.get("conditional")),
                    "basis": c["basis"],
                    "per": c.get("per", "once"),
                    "locked_funds": bool(c.get("locked_funds")),
                    "refundable": bool(c.get("refundable")),
                    "source_id": (c.get("evidence") or [{}])[0].get("source_id"),
                }
            )
        for f in w.get("facts", []):
            facts.append(
                {
                    "workflow_id": w["id"],
                    "fact_id": f["id"],
                    "label": f["label"],
                    "kind": f["kind"],
                    "value": str(f["value"]),
                    "unit": f["unit"],
                    "varies_by_cycle": bool(f.get("varies_by_cycle")),
                    "source_id": f["evidence"][0]["source_id"],
                }
            )
    for o in corpus.get("opportunities", []):
        opps.append(
            {
                "opportunity_id": o["id"],
                "name": o["name"],
                "provider": o["provider"],
                "kind": o["kind"],
                "funding": o["funding"],
                "destinations": ",".join(o["destinations"]),
                "eligible_origins": ",".join(o["eligible_origins"]),
                "levels": ",".join(o["levels"]),
                "deadline": o["deadline"].get("date"),
                "varies_by_cycle": o["deadline"]["varies_by_cycle"],
                "url": o["url"],
                "last_verified": o["last_verified"],
            }
        )
    for s in corpus["sources"]:
        led = ledger.get(s["id"], {})
        sources.append(
            {
                "source_id": s["id"],
                "url": s["url"],
                "publisher": s["publisher"],
                "kind": s["kind"],
                "format": s["format"],
                "jurisdiction": s.get("jurisdiction"),
                "http_status": led.get("http_status"),
                "sha256": led.get("sha256"),
                "verification_status": led.get("verification_status"),
                "retrieved_at": led.get("retrieved_at"),
            }
        )

    counts = {}
    for name, rows in {"workflows": workflows, "steps": steps, "costs": costs, "facts": facts, "sources": sources, "opportunities": opps}.items():
        table = pa.Table.from_pylist(rows) if rows else pa.table({"empty": pa.array([], pa.string())})
        pq.write_table(table, out_dir / f"{name}.parquet", compression="zstd")
        counts[name] = len(rows)
    (out_dir / "manifest.json").write_text(json.dumps({"tables": counts}, indent=2) + "\n")
    return counts
