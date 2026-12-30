# Contradictions log

Generated and maintained by `pipeline/verify` + manual adversarial review. Each entry compares verbatim text from two or more **official** sources that disagree on the same attribute (fee, amount, validity window, document count, deadline).

Rules:
1. Only verbatim quotes from fetched snapshots, each with its source id and the snapshot SHA-256 in `state/sources_ledger.json`.
2. A difference caused by a dated update (one page newer than the other) is still logged, with `status: explained`.
3. Every entry carries a "stricter path": the option that satisfies all sources at once.

_No contradictions logged yet. Mining starts with the first verified corpus batch._
