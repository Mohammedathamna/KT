"""Scoring version 2026.1: weights, partial scores and repeatability (ARCHITECTURE.md 5.4)."""

from app.collectors.pagespeed import PsiResult
from app.findings.catalog import rule
from app.findings.model import Category, Severity
from app.findings.scoring import SCORING_VERSION, score

MOBILE = PsiResult(strategy="mobile", scores={"performance": 60, "accessibility": 90, "seo": 100})


def by_category(result: object) -> dict[str, int | None]:
    return {item.category.value: item.score for item in result.categories}  # type: ignore[attr-defined]


def test_full_score_uses_every_weight() -> None:
    result = score(mobile=MOBILE, homepage_ok=True, homepage_error_status=False, findings=[])
    assert by_category(result) == {
        "PERFORMANCE": 60,
        "SEO": 100,
        "ACCESSIBILITY": 90,
        "MOBILE": 80,
        "TECHNICAL_QUALITY": 100,
    }
    # (60*25 + 100*20 + 90*20 + 80*20 + 100*15) / 100
    assert result.overall == 84
    assert not result.is_partial
    assert result.version == SCORING_VERSION


def test_findings_take_points_off_seo_mobile_and_technical_quality() -> None:
    findings = [
        rule("seo.missing_meta_description").finding("html"),
        rule("seo.missing_canonical").finding("html"),
        rule("mobile.small_tap_targets").finding("pagespeed"),
        rule("technical.no_https_redirect").finding("security_headers"),
        rule("technical.broken_links").finding("links", {"broken": 3}, Severity.MEDIUM),
    ]
    result = by_category(
        score(mobile=MOBILE, homepage_ok=True, homepage_error_status=False, findings=findings)
    )
    assert result["SEO"] == 93
    assert result["MOBILE"] == 70
    assert result["TECHNICAL_QUALITY"] == 70


def test_without_pagespeed_the_score_is_partial_and_never_estimated() -> None:
    failed = PsiResult(strategy="mobile", error="QUOTA")
    result = score(mobile=failed, homepage_ok=True, homepage_error_status=False, findings=[])
    assert by_category(result) == {
        "PERFORMANCE": None,
        "SEO": None,
        "ACCESSIBILITY": None,
        "MOBILE": None,
        "TECHNICAL_QUALITY": 100,
    }
    assert result.is_partial
    assert result.overall == 100  # from the measured category only
    assert [c.status.value for c in result.categories].count("UNAVAILABLE") == 4


def test_nothing_measured_gives_no_overall_score() -> None:
    result = score(mobile=None, homepage_ok=False, homepage_error_status=False, findings=[])
    assert result.overall is None
    assert result.is_partial


def test_homepage_error_status_sets_technical_quality_to_zero() -> None:
    result = by_category(score(mobile=MOBILE, homepage_ok=True, homepage_error_status=True, findings=[]))
    assert result["TECHNICAL_QUALITY"] == 0


def test_security_findings_never_change_the_score() -> None:
    plain = score(mobile=MOBILE, homepage_ok=True, homepage_error_status=False, findings=[])
    with_security = score(
        mobile=MOBILE,
        homepage_ok=True,
        homepage_error_status=False,
        findings=[rule("security.missing_csp").finding("security_headers")],
    )
    assert plain == with_security
    assert all(item.category is not Category.SECURITY for item in plain.categories)


def test_same_input_gives_the_same_score() -> None:
    findings = [rule("seo.missing_h1").finding("html"), rule("technical.redirect_chain").finding("html")]
    runs = {
        repr(score(mobile=MOBILE, homepage_ok=True, homepage_error_status=False, findings=list(findings)))
        for _ in range(5)
    }
    assert len(runs) == 1
