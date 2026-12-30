import { create, insertMultiple, search } from "@orama/orama";
import type { PaletteItem } from "./engine";

interface Doc {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  tags: string;
}

interface Semantic {
  dims: number;
  words: string[];
  wordScale: number;
  wordVecs: string;
  docIds: string[];
  docVecs: string;
}

const WORD_RE = /[a-zà-ÿ][a-zà-ÿ'-]{1,24}/gi;

function decodeInt8(b64: string): Int8Array {
  const bin = atob(b64);
  const out = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
  return out;
}

/** Concept search: query vector = sum of pre-computed word vectors; cosine against pre-computed document vectors. */
function createSemantic(sem: Semantic) {
  const words = new Map(sem.words.map((w, i) => [w, i]));
  const wv = decodeInt8(sem.wordVecs);
  const dv = decodeInt8(sem.docVecs);
  const d = sem.dims;
  return (q: string, limit = 8): { id: string; score: number }[] => {
    const qv = new Float32Array(d);
    let hits = 0;
    for (const raw of q.toLowerCase().match(WORD_RE) ?? []) {
      const row = words.get(raw) ?? words.get(raw.replace(/s$/, ""));
      if (row === undefined) continue;
      hits++;
      for (let k = 0; k < d; k++) qv[k]! += wv[row * d + k]!;
    }
    if (!hits) return [];
    let n = 0;
    for (let k = 0; k < d; k++) n += qv[k]! * qv[k]!;
    n = Math.sqrt(n) || 1;
    const scores: { id: string; score: number }[] = [];
    for (let i = 0; i < sem.docIds.length; i++) {
      let dot = 0;
      for (let k = 0; k < d; k++) dot += qv[k]! * dv[i * d + k]!;
      scores.push({ id: sem.docIds[i]!, score: dot / n / 127 });
    }
    return scores.sort((a, b) => b.score - a.score).slice(0, limit).filter((s) => s.score > 0.28);
  };
}

const TYPE_LABEL: Record<string, string> = { workflow: "workflow", step: "step", fact: "fact", opportunity: "scholarship", contradiction: "contradiction", letter: "letter", simulator: "simulator" };

export async function createOramaSearcher() {
  const [docs, sem] = await Promise.all([
    fetch("/data/search-docs.json").then((r) => r.json() as Promise<Doc[]>),
    fetch("/data/semantic.json")
      .then((r) => (r.ok ? (r.json() as Promise<Semantic>) : null))
      .catch(() => null),
  ]);
  const db = await create({ schema: { id: "string", type: "string", title: "string", body: "string", tags: "string", href: "string" } as const });
  await insertMultiple(db, docs);
  const byId = new Map(docs.map((x) => [x.id, x]));
  const concept = sem ? createSemantic(sem) : null;

  return async (q: string): Promise<PaletteItem[]> => {
    const res = await search(db, { term: q, properties: ["title", "body", "tags"], tolerance: q.length > 4 ? 1 : 0, limit: 10, boost: { title: 3, tags: 1.5 } });
    const lexical = res.hits.map((h) => h.document.id as string);
    // vectors can lag behind a fresh compile: ignore ids that are no longer in the corpus
    const semantic = concept ? concept(q).map((s) => s.id).filter((id) => byId.has(id)) : [];
    // reciprocal-rank fusion of the typo-tolerant and the concept rankings
    const fused = new Map<string, { score: number; conceptOnly: boolean }>();
    lexical.forEach((id, r) => fused.set(id, { score: 1 / (60 + r), conceptOnly: false }));
    semantic.forEach((id, r) => {
      const prev = fused.get(id);
      fused.set(id, { score: (prev?.score ?? 0) + 1 / (60 + r), conceptOnly: !prev });
    });
    return [...fused.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 8)
      .map(([id, f]) => {
        const d = byId.get(id)!;
        return {
          id: `or-${id}`,
          title: d.title,
          subtitle: d.body.slice(0, 140),
          section: "results" as const,
          href: d.href,
          badge: f.conceptOnly ? `≈ ${TYPE_LABEL[d.type] ?? d.type}` : (TYPE_LABEL[d.type] ?? d.type),
          highlight: true,
        };
      });
  };
}
