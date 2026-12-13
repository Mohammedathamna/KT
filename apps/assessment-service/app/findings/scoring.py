"""Scoring version 2026.1 (decision 0012, item 5; weights from ARCHITECTURE.md 5.4).

A pure function of the collected data and the findings: the same input always gives the
same scores. Changing any rule here means a new SCORING_VERSION.
"""

from dataclasses import dataclass
from enum import StrEnum

from app.collectors.pagespeed import PsiResult
from app.findings.model import SCORED_CATEGORIES, Category, Finding, Severity

SCORING_VERSION = "2026.1"

WEIGHTS: dict[Category, int] = {
    Category.PERFORMANCE: 25,
    Category.SEO: 20,
    Category.ACCESSIBILITY: 20,
    Category.MOBILE: 20,
    Category.TECHNICAL_QUALITY: 15,
}

# Points taken off a category score per finding found by our own checks.
SEO_PENALTY = {
    Severity.CRITICAL: 25,
    Severity.HIGH: 10,
    Severity.MEDIUM: 5,
    Severity.LOW: 2,
    Severity.INFO: 0,
}
TECHNICAL_PENALTY: dict[str, int] = {
    "technical.no_https": 40,
    "technical.no_https_redirect": 15,
    "technical.redirect_chain": 10,
    "technical.mixed_content": 10,
    "technical.large_html": 5,
}
BROKEN_LINK_PENALTY = 5
BROKEN_LINK_PENALTY_MAX = 30
MOBILE_USABILITY_PENALTY = {"mobile.no_viewport": 60, "mobile.small_tap_targets": 20}


class CategoryStatus(StrEnum):
    MEASURED = "MEASURED"
    UNAVAILABLE = "UNAVAILABLE"


@dataclass(frozen=True)
class CategoryScore:
    category: Category
    score: int | None
    weight: int
    status: CategoryStatus


@dataclass(frozen=True)
class Scores:
    overall: int | None
    is_partial: bool
    categories: list[CategoryScore]
    version: str = SCORING_VERSION


def score(
    *,
    mobile: PsiResult | None,
    homepage_ok: bool,
    homepage_error_status: bool,
    findings: list[Finding],
) -> Scores:
    """Category and overall scores.

    `homepage_ok`: our own fetch of the homepage worked (HTML, links and headers measured).
    `homepage_error_status`: the homepage answered with an error code.
    """
    psi_ok = mobile is not None and mobile.ok
    by_code: dict[str, list[Finding]] = {}
    for finding in findings:
        by_code.setdefault(finding.code, []).append(finding)

    values: dict[Category, int | None] = {}
    psi_scores = mobile.scores if psi_ok and mobile else {}

    values[Category.PERFORMANCE] = psi_scores.get("performance")
    values[Category.ACCESSIBILITY] = psi_scores.get("accessibility")

    psi_seo = psi_scores.get("seo")
    if psi_seo is not None and homepage_ok:
        penalty = sum(
            SEO_PENALTY[f.severity] for f in findings if f.category is Category.SEO and f.source == "html"
        )
        values[Category.SEO] = _clamp(psi_seo - penalty)
    else:
        values[Category.SEO] = psi_seo

    performance = psi_scores.get("performance")
    if performance is not None:
        usability = 100 - sum(points for code, points in MOBILE_USABILITY_PENALTY.items() if code in by_code)
        values[Category.MOBILE] = _clamp(round((performance + _clamp(usability)) / 2))
    else:
        values[Category.MOBILE] = None

    if not homepage_ok:
        values[Category.TECHNICAL_QUALITY] = None
    elif homepage_error_status:
        values[Category.TECHNICAL_QUALITY] = 0
    else:
        penalty = sum(points for code, points in TECHNICAL_PENALTY.items() if code in by_code)
        broken = by_code.get("technical.broken_links", [])
        if broken:
            count = int(broken[0].evidence.get("broken", 1))
            penalty += min(BROKEN_LINK_PENALTY_MAX, BROKEN_LINK_PENALTY * count)
        values[Category.TECHNICAL_QUALITY] = _clamp(100 - penalty)

    categories = [
        CategoryScore(
            category=category,
            score=values[category],
            weight=WEIGHTS[category],
            status=CategoryStatus.MEASURED if values[category] is not None else CategoryStatus.UNAVAILABLE,
        )
        for category in SCORED_CATEGORIES
    ]
    measured = [item for item in categories if item.score is not None]
    total_weight = sum(item.weight for item in measured)
    overall = (
        round(sum((item.score or 0) * item.weight for item in measured) / total_weight)
        if total_weight
        else None
    )
    return Scores(overall=overall, is_partial=len(measured) < len(categories), categories=categories)


def _clamp(value: int) -> int:
    return max(0, min(100, value))
