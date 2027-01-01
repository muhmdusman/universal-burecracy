/**
 * Verbatim-quote normalisation. MUST stay identical to pipeline/src/clearpath_pipeline/verify/normalize.py;
 * tests/fixtures/normalize-cases.json pins both implementations.
 */
const QUOTES: Record<string, string> = {
  "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'", "\u2032": "'", "\u00b4": "'", "`": "'",
  "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"', "\u2033": '"', "\u00ab": '"', "\u00bb": '"',
};
const DASHES: Record<string, string> = {
  "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2015": "-", "\u2212": "-",
};
const INVISIBLE = /[\u00ad\u200b\u200c\u200d\u2060\ufeff]/g;
const SPACES = /[\s\u00a0\u2007\u202f]+/g;
const PDF_HYPHEN_BREAK = /([\p{L}\p{N}_])-\n([\p{L}\p{N}_])/gu;
const SPACE_BEFORE_CLOSE = /\s+([)\]}.,;:!?%])/g;
const SPACE_AFTER_OPEN = /([(\[{])\s+/g;

export function normalizeQuote(text: string): string {
  let t = text.normalize("NFKC").replace(INVISIBLE, "").replace(PDF_HYPHEN_BREAK, "$1$2");
  t = Array.from(t, (c) => QUOTES[c] ?? DASHES[c] ?? c).join("");
  t = t.replace(SPACES, " ").replace(SPACE_BEFORE_CLOSE, "$1").replace(SPACE_AFTER_OPEN, "$1");
  return t.trim();
}
