"""Text normalisation shared by quote verification and contradiction mining.

The goal is to make "verbatim" robust to presentation noise (inline links splitting sentences, curly vs straight
quotes, non-breaking spaces, PDF line-break hyphenation, Markdown from reader proxies) without ever changing words.
The TypeScript side (scripts/compile-data.ts) implements the identical function; tests pin both.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata

_QUOTES = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201a": "'",
    "\u201b": "'",
    "\u2032": "'",
    "\u00b4": "'",
    "`": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u201e": '"',
    "\u201f": '"',
    "\u2033": '"',
    "\u00ab": '"',
    "\u00bb": '"',
}
_DASHES = {"\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2015": "-", "\u2212": "-"}
_INVISIBLE = re.compile("[\u00ad\u200b\u200c\u200d\u2060\ufeff]")
_SPACES = re.compile(r"[\s\u00a0\u2007\u202f]+")
_PDF_HYPHEN_BREAK = re.compile(r"(\w)-\n(\w)")
_SPACE_BEFORE_CLOSE = re.compile(r"\s+([)\]}.,;:!?%])")
_SPACE_AFTER_OPEN = re.compile(r"([(\[{])\s+")

# Markdown produced by reader proxies
_MD_LINK = re.compile(r"!?\[([^\]]*)\]\([^)]*\)")
_MD_EMPH = re.compile(r"(\*\*|__|\*|_)(?=\S)(.+?)(?<=\S)\1")
_MD_HEADING = re.compile(r"^\s{0,3}#{1,6}\s+", re.M)
_MD_BULLET = re.compile(r"^\s*(?:[*+-]|\d+\.)\s+", re.M)


def strip_markdown(text: str) -> str:
    text = _MD_LINK.sub(r"\1", text)
    text = _MD_HEADING.sub("", text)
    text = _MD_BULLET.sub("", text)
    for _ in range(2):
        text = _MD_EMPH.sub(r"\2", text)
    return text


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    text = _INVISIBLE.sub("", text)
    text = _PDF_HYPHEN_BREAK.sub(r"\1\2", text)
    text = "".join(_QUOTES.get(c, _DASHES.get(c, c)) for c in text)
    text = _SPACES.sub(" ", text)
    text = _SPACE_BEFORE_CLOSE.sub(r"\1", text)
    text = _SPACE_AFTER_OPEN.sub(r"\1", text)
    return text.strip()


def quote_hash(quote: str) -> str:
    return hashlib.sha256(normalize(quote).encode("utf-8")).hexdigest()[:16]


def find_quote(haystack_normalized: str, quote: str) -> str | None:
    """Return the match mode ("exact" or "casefold") or None."""
    q = normalize(quote)
    if not q:
        return None
    if q in haystack_normalized:
        return "exact"
    if q.casefold() in haystack_normalized.casefold():
        return "casefold"
    return None
