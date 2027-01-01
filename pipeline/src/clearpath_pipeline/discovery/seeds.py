"""Discovery plan: seed URLs and search waves per corpus tier.

Seeds are starting points only. A source enters data/sources.json after a human/agent review confirms it is the
canonical official page; community sources are labelled community_tip and never back an official rule.
"""

from __future__ import annotations

SEARCH_WAVES: dict[int, list[str]] = {
    1: [
        "Erasmus Mundus Joint Masters scholarship eligibility site:europa.eu",
        "DAAD scholarship database development-related postgraduate courses EPOS",
        "Chevening scholarship eligibility criteria site:chevening.org",
        "Fulbright Pakistan USEFP masters application",
        "MEXT scholarship research students embassy application",
        "Global Korea Scholarship graduate application guidelines",
        "Stipendium Hungaricum application guide",
        "Turkiye Burslari graduate scholarship requirements",
        "Commonwealth Master's Scholarships eligibility site:cscuk.fcdo.gov.uk",
        "Eiffel Excellence Scholarship Programme Campus France",
        "Swiss Government Excellence Scholarships foreign scholars",
        "Australia Awards Scholarships eligibility",
    ],
    2: [
        "German national visa student Consular Services Portal digital.diplo.de",
        "blocked account amount students Germany visa site:diplo.de",
        "UK Student visa financial requirement 28 days site:gov.uk",
        "F-1 student visa DS-160 SEVIS fee site:travel.state.gov",
        "Canada study permit proof of financial support site:canada.ca",
        "Germany Opportunity Card Chancenkarte points site:make-it-in-germany.com",
        "Apostille Convention status table objections site:hcch.net",
        "HEC degree attestation e-attestation fee per document",
    ],
    3: [
        "tenancy deposit protection scheme landlord must protect 30 days site:gov.uk",
        "deposit dispute adjudication free TDP site:gov.uk",
        "EU261 flight delay compensation amounts site:europa.eu",
        "late commercial payment interest statutory site:gov.uk",
        "US DOT airline refund rule automatic refunds site:transportation.gov",
    ],
    4: [
        "digital nomad visa official requirements income threshold",
        "student accessibility disability support visa applicants",
    ],
}


def plan(tier: int | None = None) -> dict[int, list[str]]:
    return {t: q for t, q in SEARCH_WAVES.items() if tier is None or t == tier}
