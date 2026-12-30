"""Turn fetched bytes into plain text for verification.

HTML  -> lexbor DOM text (script/style removed). Docling is used for PDFs when installed (layout-aware, OCR),
         falling back to pypdf; scanned PDFs without a text layer are reported as empty so the ledger says so.
Markdown (reader proxy) -> markdown stripped to text.
"""

from __future__ import annotations

import io
import tempfile
from pathlib import Path


def html_to_text(content: bytes) -> str:
    from selectolax.lexbor import LexborHTMLParser

    tree = LexborHTMLParser(content.decode("utf-8", "replace"))
    for node in tree.css("script, style, noscript, svg, template"):
        node.decompose()
    root = tree.body or tree.root
    return root.text(separator=" ") if root else ""


def pdf_to_text(content: bytes, prefer_docling: bool = False) -> tuple[str, str]:
    """Returns (text, engine)."""
    if prefer_docling:
        try:
            from docling.document_converter import DocumentConverter  # type: ignore[import-not-found]

            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
                f.write(content)
                tmp = Path(f.name)
            try:
                doc = DocumentConverter().convert(str(tmp)).document
                return doc.export_to_markdown(), "docling"
            finally:
                tmp.unlink(missing_ok=True)
        except Exception:
            pass
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(content))
    return "\n".join((p.extract_text() or "") for p in reader.pages), "pypdf"


def to_text(content: bytes, content_type: str, prefer_docling: bool = False) -> tuple[str, str]:
    from ..verify.normalize import strip_markdown

    ctype = (content_type or "").lower()
    if "via=reader_proxy" in ctype:
        raw = content.decode("utf-8", "replace")
        body = raw.split("Markdown Content:", 1)[-1]
        return strip_markdown(body), "reader_proxy_markdown"
    if "pdf" in ctype or content[:5] == b"%PDF-":
        return pdf_to_text(content, prefer_docling)
    return html_to_text(content), "lexbor"
