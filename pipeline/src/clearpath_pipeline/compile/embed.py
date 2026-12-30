"""Pre-computed semantic layer for Cmd+K search (no model at runtime).

Build time: a static embedding model (model2vec, potion-base-8M) encodes every search document and a word
vocabulary. Vectors are PCA-reduced and int8-quantised into apps/web/public/data/semantic.json.
Query time (browser): split the query into words, sum the looked-up word vectors, normalise, cosine against
the document vectors. Unknown words simply contribute nothing; Orama's fuzzy index covers typos.
"""

from __future__ import annotations

import base64
import json
import re

from ..config import WEB_PUBLIC

MODEL = "minishlab/potion-base-8M"
DIMS = 48
MAX_VOCAB = 12000
KEEP_RELEVANT = 2600
WORD_RE = re.compile(r"[a-zà-ÿ][a-zà-ÿ'-]{1,24}", re.I)


def _b64(arr) -> str:  # noqa: ANN001 - numpy array
    return base64.b64encode(arr.tobytes()).decode("ascii")


def build() -> dict[str, int]:
    import numpy as np
    from model2vec import StaticModel

    docs = json.loads((WEB_PUBLIC / "data" / "search-docs.json").read_text())
    model = StaticModel.from_pretrained(MODEL)

    # vocabulary: whole-word tokens of the model (frequency-ordered) + every word in the corpus
    vocab_tokens = [t for t, _ in sorted(model.tokenizer.get_vocab().items(), key=lambda kv: kv[1])]
    common = [t for t in vocab_tokens if t.isalpha() and len(t) >= 3 and not t.startswith("##")][:MAX_VOCAB]
    corpus_words = {w.lower() for d in docs for w in WORD_RE.findall(f"{d['title']} {d['body']} {d['tags']}")}
    doc_texts = [f"{d['title']}. {d['title']}. {d['body']} {d['tags']}" for d in docs]
    doc_vecs = model.encode(doc_texts)

    # keep only the general vocabulary that is semantically close to something in the corpus
    candidates = sorted(set(common) - corpus_words)
    cand_vecs = model.encode(candidates)
    dn = doc_vecs / (np.linalg.norm(doc_vecs, axis=1, keepdims=True) + 1e-9)
    cn = cand_vecs / (np.linalg.norm(cand_vecs, axis=1, keepdims=True) + 1e-9)
    relevance = (cn @ dn.T).max(axis=1)
    keep = {candidates[i] for i in np.argsort(-relevance)[:KEEP_RELEVANT]}
    words = sorted(corpus_words | keep)
    word_vecs = model.encode(words)

    stacked = np.vstack([doc_vecs, word_vecs]).astype(np.float64)
    mean = stacked.mean(axis=0)
    _, _, vt = np.linalg.svd(stacked - mean, full_matrices=False)
    proj = vt[:DIMS].T  # (256, DIMS)

    d = (doc_vecs - mean) @ proj
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    w = (word_vecs - mean) @ proj
    w_scale = float(np.abs(w).max()) or 1.0

    out = {
        "model": MODEL,
        "dims": DIMS,
        "words": words,
        "wordScale": w_scale,
        "wordVecs": _b64(np.clip(np.round(w / w_scale * 127), -127, 127).astype(np.int8)),
        "docIds": [x["id"] for x in docs],
        "docVecs": _b64(np.clip(np.round(d * 127), -127, 127).astype(np.int8)),
    }
    (WEB_PUBLIC / "data" / "semantic.json").write_text(json.dumps(out, separators=(",", ":")))
    return {"docs": len(docs), "words": len(words), "dims": DIMS}
