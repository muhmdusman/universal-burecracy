import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Corpus } from "@clearpath/schemas";

/** Build-time only (server components during `next build`): reads the compiled corpus from public/. */
let cache: Corpus | null = null;
export function getCorpus(): Corpus {
  if (!cache) cache = JSON.parse(readFileSync(join(process.cwd(), "public", "data", "corpus.json"), "utf8")) as Corpus;
  return cache;
}

export function getStats(): Record<string, number | string> {
  return JSON.parse(readFileSync(join(process.cwd(), "public", "data", "stats.json"), "utf8"));
}
