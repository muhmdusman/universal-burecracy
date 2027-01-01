from clearpath_pipeline.verify.normalize import find_quote, normalize, quote_hash, strip_markdown


def test_curly_quotes_dashes_and_spaces():
    assert normalize("have a bachelor\u2019s degree \u2013 first\u00a0degree") == "have a bachelor's degree - first degree"


def test_inline_link_splits_are_rejoined():
    raw = "1 to 2 academic years (60, 90 or 120\nECTS credits\n)."
    assert normalize(raw) == "1 to 2 academic years (60, 90 or 120 ECTS credits)."


def test_pdf_hyphenation_join():
    assert normalize("appli-\ncation fee") == "application fee"


def test_soft_hyphen_and_zero_width_removed():
    assert normalize("visa\u00ad application\u200b") == "visa application"


def test_find_quote_modes():
    hay = normalize("The attestation fee is Rs. 3,000 per document (degree, transcript).")
    assert find_quote(hay, "The attestation fee is Rs. 3,000 per document") == "exact"
    assert find_quote(hay, "THE ATTESTATION FEE is Rs. 3,000") == "casefold"
    assert find_quote(hay, "The attestation fee is Rs. 4,000") is None


def test_strip_markdown():
    md = "**Bold** and [a link](https://x.y) and\n*   bullet item\n## Heading"
    assert normalize(strip_markdown(md)) == "Bold and a link and bullet item Heading"


def test_quote_hash_is_normalisation_invariant():
    assert quote_hash("bachelor\u2019s  degree") == quote_hash("bachelor's degree")
