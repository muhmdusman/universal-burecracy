import json
from pathlib import Path

from clearpath_pipeline.verify.normalize import normalize

CASES = json.loads((Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "normalize-cases.json").read_text())


def test_normalize_matches_shared_fixture():
    for case in CASES:
        assert normalize(case["in"]) == case["out"], case
