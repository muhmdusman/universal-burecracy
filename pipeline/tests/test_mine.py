from collections import defaultdict

from clearpath_pipeline.verify.mine import cross_source_conflicts, extract_facts


def _group(facts):
    g = defaultdict(list)
    for f in facts:
        g[(f.attribute, f.currency)].append(f)
    return g


def test_same_source_context_differences_are_not_contradictions():
    page = "You need £1,570 per month for courses in London and £1,203 per month for courses outside London."
    assert cross_source_conflicts(_group(extract_facts("gov", page))) == []


def test_cross_source_disagreement_is_reported():
    a = extract_facts("finance-page", "The blocked account amount is 11.904,00 Euros yearly.")
    b = extract_facts("pdf-checklist", "blocked account (11,208 EUR for one year)")
    out = cross_source_conflicts(_group(a + b))
    assert out and out[0]["attribute"] == "blocked_account_amount"
    assert {11904.0, 11208.0} <= set(out[0]["values"])
    assert out[0]["sources"] == ["finance-page", "pdf-checklist"]


def test_number_parsing_handles_european_and_english_separators():
    facts = extract_facts("x", "blocked account of 11.904,00 Euros or 11,904 EUR or € 75.00 visa fee")
    values = sorted({round(f.value, 2) for f in facts})
    assert 11904.0 in values and 75.0 in values
