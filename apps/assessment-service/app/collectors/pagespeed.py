"""The pagespeed collector: Google PageSpeed Insights API v5 (ARCHITECTURE.md 5.3).

Google's servers load the website, not ours. The request goes through the safe client like
every other request. The API key is sent in the query string and is never logged or stored:
the raw response kept in storage is Google's JSON, which does not contain it.
"""

import json
import time
from dataclasses import dataclass, field
from typing import Any, Literal
from urllib.parse import urlencode

from app.findings.catalog import rule
from app.findings.model import Finding, Severity
from app.security.safe_http import FetchFailed, SafeHttpClient
from app.security.url_guard import UrlRejected

SOURCE = "pagespeed"
API_URL = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"
CATEGORIES = ("performance", "accessibility", "seo", "best-practices")
TIMEOUT_SECONDS = 70.0
MAX_BYTES = 25 * 1024 * 1024

Strategy = Literal["mobile", "desktop"]
PsiError = Literal["QUOTA", "RATE_LIMITED", "TIMEOUT", "API_ERROR", "TARGET_ERROR", "BUDGET_EXHAUSTED"]


@dataclass(frozen=True)
class PsiResult:
    strategy: Strategy
    scores: dict[str, int | None] = field(default_factory=dict)
    """0-100 per Lighthouse category, None when Lighthouse could not score it."""
    audits: dict[str, dict[str, Any]] = field(default_factory=dict)
    lab_lcp_ms: float | None = None
    field_lcp_ms: float | None = None
    """Chrome UX Report 75th percentile, when Google has field data for this URL or origin."""
    field_source: Literal["url", "origin"] | None = None
    lighthouse_version: str | None = None
    raw: bytes | None = None
    elapsed_ms: int = 0
    error: PsiError | None = None
    http_status: int | None = None

    @property
    def ok(self) -> bool:
        return self.error is None


# Audits kept as evidence (the rest stays in the raw output).
KEPT_AUDITS = (
    "largest-contentful-paint",
    "first-contentful-paint",
    "total-blocking-time",
    "cumulative-layout-shift",
    "speed-index",
    "interactive",
    "server-response-time",
    "total-byte-weight",
    "uses-optimized-images",
    "modern-image-formats",
    "uses-responsive-images",
    "offscreen-images",
    "render-blocking-resources",
    "render-blocking-insight",
    "unused-javascript",
    "color-contrast",
    "image-alt",
    "label",
    "link-name",
    "button-name",
    "html-has-lang",
    "viewport",
    "target-size",
)


async def collect(client: SafeHttpClient, url: str, strategy: Strategy, *, api_key: str | None) -> PsiResult:
    query: list[tuple[str, str]] = [("url", url), ("strategy", strategy), ("locale", "en")]
    query += [("category", category) for category in CATEGORIES]
    if api_key:
        query.append(("key", api_key))
    started = time.monotonic()
    try:
        response = await client.get(
            f"{API_URL}?{urlencode(query)}",
            accept=("application/json",),
            max_bytes=MAX_BYTES,
            timeout_seconds=TIMEOUT_SECONDS,
            follow_redirects=False,
        )
    except FetchFailed as error:
        code: PsiError = "TIMEOUT" if error.code == "TIMEOUT" else "API_ERROR"
        return PsiResult(strategy=strategy, error=code, elapsed_ms=_ms(started))
    except UrlRejected:
        return PsiResult(strategy=strategy, error="API_ERROR", elapsed_ms=_ms(started))

    elapsed = _ms(started)
    if response.status != 200 or response.truncated:
        return PsiResult(
            strategy=strategy,
            error=_error_for(response.status, response.body),
            elapsed_ms=elapsed,
            http_status=response.status,
        )
    try:
        data = json.loads(response.body)
    except ValueError:
        return PsiResult(strategy=strategy, error="API_ERROR", elapsed_ms=elapsed, http_status=200)
    return parse(data, strategy, raw=response.body, elapsed_ms=elapsed)


def parse(
    data: dict[str, Any], strategy: Strategy, *, raw: bytes | None = None, elapsed_ms: int = 0
) -> PsiResult:
    lighthouse = data.get("lighthouseResult") or {}
    if lighthouse.get("runtimeError", {}).get("code") not in (None, "NO_ERROR"):
        # Lighthouse could not load the page (for example DNS failure or a 4xx/5xx document).
        return PsiResult(
            strategy=strategy, error="TARGET_ERROR", raw=raw, elapsed_ms=elapsed_ms, http_status=200
        )

    categories = lighthouse.get("categories") or {}
    scores: dict[str, int | None] = {}
    for name in CATEGORIES:
        score = (categories.get(name) or {}).get("score")
        scores[name] = round(score * 100) if isinstance(score, (int, float)) else None

    all_audits = lighthouse.get("audits") or {}
    audits: dict[str, dict[str, Any]] = {}
    for audit_id in KEPT_AUDITS:
        audit = all_audits.get(audit_id)
        if not isinstance(audit, dict):
            continue
        details = audit.get("details") or {}
        items = details.get("items")
        audits[audit_id] = {
            "score": audit.get("score"),
            "numericValue": audit.get("numericValue"),
            "displayValue": audit.get("displayValue"),
            "savingsBytes": details.get("overallSavingsBytes"),
            "savingsMs": details.get("overallSavingsMs") or (audit.get("metricSavings") or {}).get("FCP"),
            "items": len(items) if isinstance(items, list) else None,
        }

    field_lcp, field_source = _field_lcp(data)
    lab_lcp = audits.get("largest-contentful-paint", {}).get("numericValue")
    return PsiResult(
        strategy=strategy,
        scores=scores,
        audits=audits,
        lab_lcp_ms=float(lab_lcp) if isinstance(lab_lcp, (int, float)) else None,
        field_lcp_ms=field_lcp,
        field_source=field_source,
        lighthouse_version=lighthouse.get("lighthouseVersion"),
        raw=raw,
        elapsed_ms=elapsed_ms,
    )


def _field_lcp(data: dict[str, Any]) -> tuple[float | None, Literal["url", "origin"] | None]:
    for key, source in (("loadingExperience", "url"), ("originLoadingExperience", "origin")):
        experience = data.get(key) or {}
        if experience.get("origin_fallback") and source == "url":
            continue
        percentile = ((experience.get("metrics") or {}).get("LARGEST_CONTENTFUL_PAINT_MS") or {}).get(
            "percentile"
        )
        if isinstance(percentile, (int, float)):
            return float(percentile), source  # type: ignore[return-value]
    return None, None


def _error_for(status: int, body: bytes) -> PsiError:
    text = body[:4000].decode("utf-8", errors="replace").lower()
    if status == 429 and ("quota" in text or "per day" in text):
        return "QUOTA"
    if status == 429:
        return "RATE_LIMITED"
    if status in (400, 500) and (
        "lighthouse returned error" in text
        or "failed_document_request" in text
        or "errored_document_request" in text
    ):
        return "TARGET_ERROR"
    return "API_ERROR"


def _ms(started: float) -> int:
    return int((time.monotonic() - started) * 1000)


def findings(mobile: PsiResult) -> list[Finding]:
    """Findings from the mobile run (most visitors in the region browse on phones)."""
    if not mobile.ok:
        return []
    audits = mobile.audits
    found: list[Finding] = []

    def value(audit_id: str, key: str = "numericValue") -> float | None:
        raw = audits.get(audit_id, {}).get(key)
        return float(raw) if isinstance(raw, (int, float)) else None

    def evidence(audit_id: str, **extra: Any) -> dict[str, Any]:
        audit = audits.get(audit_id, {})
        return {
            "audit": audit_id,
            "value": audit.get("numericValue"),
            "display": audit.get("displayValue"),
            "strategy": "mobile",
            **extra,
        }

    def failed(audit_id: str) -> bool:
        return audits.get(audit_id, {}).get("score") == 0

    lcp = value("largest-contentful-paint")
    if lcp is not None and lcp > 2500:
        found.append(
            rule("performance.slow_lcp").finding(
                SOURCE, evidence("largest-contentful-paint"), Severity.HIGH if lcp > 4000 else Severity.MEDIUM
            )
        )
    tbt = value("total-blocking-time")
    if tbt is not None and tbt > 200:
        found.append(
            rule("performance.slow_interaction").finding(
                SOURCE, evidence("total-blocking-time"), Severity.HIGH if tbt > 600 else Severity.MEDIUM
            )
        )
    cls = value("cumulative-layout-shift")
    if cls is not None and cls > 0.1:
        found.append(
            rule("performance.layout_shift").finding(
                SOURCE, evidence("cumulative-layout-shift"), Severity.HIGH if cls > 0.25 else Severity.MEDIUM
            )
        )
    ttfb = value("server-response-time")
    if ttfb is not None and ttfb > 600:
        found.append(
            rule("performance.slow_server_response").finding(
                SOURCE, evidence("server-response-time"), Severity.HIGH if ttfb > 1800 else Severity.MEDIUM
            )
        )
    weight = value("total-byte-weight")
    if weight is not None and weight > 4_000_000:
        found.append(
            rule("performance.heavy_page").finding(
                SOURCE,
                evidence("total-byte-weight"),
                Severity.HIGH if weight > 8_000_000 else Severity.MEDIUM,
            )
        )

    image_savings = sum(
        value(audit_id, "savingsBytes") or 0
        for audit_id in (
            "uses-optimized-images",
            "modern-image-formats",
            "uses-responsive-images",
            "offscreen-images",
        )
    )
    if image_savings > 200_000:
        found.append(
            rule("performance.unoptimized_images").finding(
                SOURCE, {"savingsBytes": round(image_savings), "strategy": "mobile"}
            )
        )
    blocking = max(
        value("render-blocking-resources", "savingsMs") or 0,
        value("render-blocking-insight", "savingsMs") or 0,
    )
    if blocking > 500:
        found.append(
            rule("performance.render_blocking").finding(
                SOURCE, {"savingsMs": round(blocking), "strategy": "mobile"}
            )
        )
    unused_js = value("unused-javascript", "savingsBytes")
    if unused_js is not None and unused_js > 150_000:
        found.append(
            rule("performance.unused_javascript").finding(
                SOURCE, {"savingsBytes": round(unused_js), "strategy": "mobile"}
            )
        )

    for audit_id, code in (
        ("color-contrast", "accessibility.low_contrast"),
        ("image-alt", "accessibility.images_missing_alt"),
        ("label", "accessibility.unlabeled_fields"),
        ("html-has-lang", "accessibility.missing_language"),
    ):
        if failed(audit_id):
            found.append(
                rule(code).finding(SOURCE, {"audit": audit_id, "items": audits[audit_id].get("items")})
            )
    unnamed = [audit_id for audit_id in ("link-name", "button-name") if failed(audit_id)]
    if unnamed:
        found.append(
            rule("accessibility.unnamed_controls").finding(
                SOURCE, {"audits": unnamed, "items": sum(audits[a].get("items") or 0 for a in unnamed)}
            )
        )

    if failed("viewport"):
        found.append(rule("mobile.no_viewport").finding(SOURCE, {"audit": "viewport"}))
    if failed("target-size"):
        found.append(
            rule("mobile.small_tap_targets").finding(
                SOURCE, {"audit": "target-size", "items": audits["target-size"].get("items")}
            )
        )
    performance = mobile.scores.get("performance")
    if performance is not None and performance < 50:
        found.append(
            rule("mobile.slow_on_mobile").finding(
                SOURCE, {"performanceScore": performance, "strategy": "mobile"}
            )
        )
    return found
