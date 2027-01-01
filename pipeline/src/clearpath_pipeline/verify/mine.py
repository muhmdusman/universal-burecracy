"""Contradiction mining over verified snapshots.

Extracts money amounts, durations and currency conversions with their surrounding words, groups them by
attribute keywords and flags (a) the same attribute with different values across sources and (b) inconsistent
implied exchange rates. Output is a candidate list for adversarial review; confirmed cases are authored into
data/contradictions/ with verbatim quotes and then verified like every other claim.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from dataclasses import asdict, dataclass

from ..config import STATE_DIR, TEXT_DIR

ATTRIBUTES: dict[str, list[str]] = {
    "blocked_account_amount": ["blocked account", "blocked bank account", "sperrkonto"],
    "visa_fee_national": ["long-term visa", "national visa", 'cat. "d"', "visa fee"],
    "visa_fee_schengen": ["schengen visa"],
    "attestation_fee": ["attestation fee", "attestation of original", "fee for the documents", "per document"],
    "consular_service_fee": ["fee to be paid directly", "release letter", "fee (cash"],
    "processing_time": ["processing time", "calendar days", "working days"],
    "scholarship_monthly": ["euros/month", "per month", "monthly"],
}

_CUR = r"€|EUR|Euros?|PKR|Rs\.?|Rupees|£|GBP|\$|USD"
_NUM = r"\d{1,3}(?:[ .,]\d{3})*(?:[.,]\d{1,2})?|\d+"
_MONEY = re.compile(rf"(?P<pre>{_CUR})?\s?(?P<num>{_NUM})(?:,-)?\s?(?P<post>€|EUR|Euros?|PKR|Rs\.?|Rupees|£|GBP|USD)?", re.I)
_CONVERSION = re.compile(
    r"(?P<eur>\d+(?:[.,]\d+)?)\s?(?:,-\s?)?(?:€|EUR|Euros?)\s?[;(]?\s?(?:about|around|approx\.?|ca\.?)?\s?(?P<pkr>\d{1,3}(?:[ .,]\d{3})+|\d+)\s?PKR",
    re.I,
)


def _num(s: str) -> float | None:
    s = s.strip().replace(" ", "")
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?", s):
        # thousands separators; decide decimal by last separator group length
        if re.search(r"[.,]\d{1,2}$", s) and not re.search(r"[.,]\d{3}$", s):
            dec = s[-3] if s[-3] in ".," else s[-2]
            whole, frac = s.rsplit(dec, 1)
            return float(re.sub(r"[.,]", "", whole) + "." + frac)
        return float(re.sub(r"[.,]", "", s))
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return None


def _currency(pre: str | None, post: str | None) -> str | None:
    tok = (pre or post or "").lower().rstrip(".")
    if tok in ("€", "eur", "euro", "euros"):
        return "EUR"
    if tok in ("pkr", "rs", "rupees"):
        return "PKR"
    if tok in ("£", "gbp"):
        return "GBP"
    if tok in ("$", "usd"):
        return "USD"
    return None


@dataclass
class Fact:
    source_id: str
    attribute: str
    value: float
    currency: str
    context: str


def extract_facts(source_id: str, text: str) -> list[Fact]:
    facts: list[Fact] = []
    low = text.lower()
    for m in _MONEY.finditer(text):
        cur = _currency(m.group("pre"), m.group("post"))
        val = _num(m.group("num"))
        if not cur or val is None or val == 0:
            continue
        start, end = max(0, m.start() - 140), min(len(text), m.end() + 60)
        window = low[start:end]
        for attr, kws in ATTRIBUTES.items():
            if any(k in window for k in kws):
                facts.append(Fact(source_id, attr, val, cur, text[start:end].strip()))
    return facts


def cross_source_conflicts(by_attr: dict[tuple[str, str], list[Fact]]) -> list[dict]:
    """Keep only attributes where two *different* sources state different values.

    Differences inside one source (e.g. "London" vs "outside London" rates on the same page) are context,
    not contradictions, so they are not reported.
    """
    out = []
    for (attr, cur), items in sorted(by_attr.items()):
        pairs = {(i.source_id, round(i.value, 2)) for i in items}
        conflicting = any(s1 != s2 and v1 != v2 for s1, v1 in pairs for s2, v2 in pairs)
        if conflicting:
            out.append(
                {
                    "attribute": attr,
                    "currency": cur,
                    "values": sorted({v for _, v in pairs}),
                    "sources": sorted({s for s, _ in pairs}),
                    "facts": [asdict(i) for i in items][:12],
                }
            )
    return out


def mine() -> dict:
    facts: list[Fact] = []
    conversions: list[dict] = []
    for f in sorted(TEXT_DIR.glob("*.txt")):
        sid = f.stem
        text = f.read_text()
        facts.extend(extract_facts(sid, text))
        for m in _CONVERSION.finditer(text):
            eur, pkr = _num(m.group("eur")), _num(m.group("pkr"))
            if eur and pkr:
                conversions.append(
                    {"source_id": sid, "eur": eur, "pkr": pkr, "rate": round(pkr / eur, 1), "context": text[max(0, m.start() - 120) : m.end() + 40]}
                )

    by_attr: dict[tuple[str, str], list[Fact]] = defaultdict(list)
    for fa in facts:
        by_attr[(fa.attribute, fa.currency)].append(fa)
    candidates = cross_source_conflicts(by_attr)
    rate_flags = []
    if len(conversions) > 1:
        rates = [c["rate"] for c in conversions]
        lo, hi = min(rates), max(rates)
        if hi / lo > 1.15:
            rate_flags.append({"issue": "inconsistent implied EUR->PKR exchange rates", "min": lo, "max": hi, "conversions": conversions})
    out = {"candidates": candidates, "exchange_rate_flags": rate_flags, "facts_extracted": len(facts)}
    (STATE_DIR / "contradiction_candidates.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    return out
