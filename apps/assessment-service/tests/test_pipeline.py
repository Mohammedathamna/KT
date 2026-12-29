"""The whole pipeline with a simulated network (ARCHITECTURE.md 5.3; M4 exit criteria)."""

import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import httpx2
import pytest

from app.api.schemas import AssessmentRequest, Use
from app.pipeline.run import Dependencies, run_assessment
from app.security.safe_http import SafeHttpClient
from app.security.throttle import HostThrottle
from tests.conftest import make_settings
from tests.test_collectors import GOOD_PAGE, psi_response

ASSESSMENT_ID = UUID("01938f5e-0000-7000-8000-000000000001")
FIXED_NOW = datetime(2026, 12, 13, 12, 0, tzinfo=UTC)
TABLE = {
    "shop.example.com": ["93.184.215.14"],
    "www.googleapis.com": ["142.250.74.10"],
    "internal.example.com": ["10.0.0.7"],
}


class AllowAllQuota:
    def __init__(self, allow: bool = True) -> None:
        self.allow = allow
        self.errors: list[str] = []

    async def acquire(self, use: Use) -> bool:
        return self.allow

    async def record_error(self, code: str) -> None:
        self.errors.append(code)


def network(overrides: dict[str, Callable[[httpx2.Request], httpx2.Response]] | None = None) -> Any:
    psi_calls: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        host = request.headers["host"]
        key = f"{request.url.scheme}://{host}{request.url.path}"
        if overrides and key in overrides:
            return overrides[key](request)
        if host == "www.googleapis.com":
            psi_calls.append(request.url.params["strategy"])
            assert "key" not in request.url.params  # no key configured in these tests
            return httpx2.Response(200, json=psi_response())
        if request.url.scheme == "http":
            return httpx2.Response(301, headers={"location": f"https://{host}/"})
        if request.url.path == "/":
            return httpx2.Response(200, headers={"content-type": "text/html; charset=utf-8"}, text=GOOD_PAGE)
        if request.url.path == "/about":
            return httpx2.Response(404, headers={"content-type": "text/html"})
        return httpx2.Response(200, headers={"content-type": "text/html"})

    handler.psi_calls = psi_calls  # type: ignore[attr-defined]
    return handler


def deps(handler: Any, quota: Any = None) -> Dependencies:
    async def resolve(host: str, port: int) -> list[str]:
        return TABLE.get(host, [])

    return Dependencies(
        settings=make_settings(),
        quota=quota or AllowAllQuota(),
        client_factory=lambda: SafeHttpClient(
            resolver=resolve, transport=httpx2.MockTransport(handler), throttle=HostThrottle(per_second=1000)
        ),
        now=lambda: FIXED_NOW,
    )


def request(url: str = "https://shop.example.com", **extra: Any) -> AssessmentRequest:
    return AssessmentRequest(assessment_id=ASSESSMENT_ID, url=url, locale="ar", **extra)


async def test_a_website_is_assessed_end_to_end() -> None:
    handler = network()
    result = await run_assessment(request(), deps(handler))

    assert result.status == "SCORED"
    assert result.final_url == "https://shop.example.com/"
    assert sorted(handler.psi_calls) == ["desktop", "mobile"]
    scores = {item.category.value: item.score for item in result.categories}
    assert scores == {
        "PERFORMANCE": 42,
        "SEO": 92,
        "ACCESSIBILITY": 88,
        "MOBILE": 71,
        "TECHNICAL_QUALITY": 95,
    }
    assert result.overall_score == 75  # (42*25 + 92*20 + 88*20 + 71*20 + 95*15) / 100 = 74.95
    assert not result.is_partial
    codes = {finding.code for finding in result.findings}
    assert "technical.broken_links" in codes  # /about returns 404
    assert "performance.slow_lcp" in codes
    assert "technical.no_https_redirect" not in codes  # http:// redirects to https://
    assert result.limitations.checked == ["html", "links", "pagespeed", "security_headers", "technology"]
    assert result.limitations.notes == ["raw_output_not_stored"]
    assert result.signals.field_lcp_ms == 3100
    assert result.measured_at == FIXED_NOW


async def test_same_input_gives_the_same_result() -> None:
    first = await run_assessment(request(), deps(network()))
    second = await run_assessment(request(), deps(network()))
    assert first.model_dump(exclude={"signals"}) == second.model_dump(exclude={"signals"})


@pytest.mark.parametrize(
    ("url", "code"),
    [
        ("http://127.0.0.1/", "URL_BLOCKED"),
        ("http://169.254.169.254/latest/meta-data/", "URL_BLOCKED"),
        ("https://localhost/", "URL_BLOCKED"),
        ("https://internal.example.com/", "URL_BLOCKED"),
        ("https://unknown.example.com/", "DNS_NO_ADDRESS"),
        ("not a url at all", "URL_INVALID"),
    ],
)
async def test_internal_and_invalid_addresses_fail_clearly(url: str, code: str) -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise AssertionError("no request may be sent")

    result = await run_assessment(request(url), deps(handler))
    assert result.status == "FAILED"
    assert result.failure_code == code
    assert result.overall_score is None
    assert result.findings == []


async def test_a_website_that_does_not_respond_fails_clearly() -> None:
    def refuse(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("connection refused")

    result = await run_assessment(request(), deps(network({"https://shop.example.com/": refuse})))
    assert result.status == "FAILED"
    assert result.failure_code == "UNREACHABLE"


async def test_redirect_to_an_internal_address_fails() -> None:
    def to_internal(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(302, headers={"location": "https://internal.example.com/admin"})

    result = await run_assessment(request(), deps(network({"https://shop.example.com/": to_internal})))
    assert result.failure_code == "URL_BLOCKED"


async def test_used_up_pagespeed_budget_gives_a_partial_score_not_an_estimate() -> None:
    handler = network()
    quota = AllowAllQuota(allow=False)
    result = await run_assessment(request(), deps(handler, quota))
    assert handler.psi_calls == []
    assert result.status == "SCORED"
    assert result.is_partial
    assert "psi_budget_exhausted" in result.limitations.notes
    assert result.limitations.unavailable == ["pagespeed"]
    unavailable = {item.category.value for item in result.categories if item.score is None}
    assert unavailable == {"PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE"}


async def test_pagespeed_errors_are_counted() -> None:
    quota = AllowAllQuota()
    overrides = {
        "https://www.googleapis.com/pagespeedonline/v5/runPagespeed": lambda request: httpx2.Response(
            429, json={"error": {"message": "Quota exceeded for quota metric 'Queries per day'"}}
        )
    }
    result = await run_assessment(request(), deps(network(overrides), quota))
    assert quota.errors == ["QUOTA", "QUOTA"]
    assert result.signals.psi_errors == ["QUOTA"]
    assert result.is_partial


async def test_a_scanner_refusal_is_not_reported_as_a_broken_website() -> None:
    def forbidden(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(403, headers={"content-type": "text/html"}, text="<h1>Access denied</h1>")

    result = await run_assessment(request(), deps(network({"https://shop.example.com/": forbidden})))
    assert result.status == "SCORED"
    assert "scanner_refused" in result.limitations.notes
    assert "technical.error_status" not in {finding.code for finding in result.findings}
    assert next(c for c in result.categories if c.category == "TECHNICAL_QUALITY").score is None


async def test_non_html_pages_fail() -> None:
    def pdf(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, headers={"content-type": "application/pdf"}, content=b"%PDF")

    result = await run_assessment(request(), deps(network({"https://shop.example.com/": pdf})))
    assert result.failure_code == "NOT_HTML"


async def test_result_is_valid_json_for_the_callback() -> None:
    result = await run_assessment(request(), deps(network()))
    data = json.loads(result.model_dump_json())
    assert data["assessment_id"] == str(ASSESSMENT_ID)
    assert data["findings"][0]["title"]["ar"]
