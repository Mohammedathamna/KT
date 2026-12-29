"""The assessment pipeline (ARCHITECTURE.md 5.3).

receive job → URL guard → homepage fetch → collectors in parallel, each with a limit
            → findings → scores → result (delivered by the worker)

The whole assessment has 120 seconds (SECURITY.md 3.4). A check that does not finish in
time is listed as unavailable; nothing is estimated. The assessment FAILS only when the
website itself cannot be reached (or may not be reached): then there is nothing to score.
"""

import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Protocol
from uuid import UUID

import structlog

from app import __version__
from app.api.schemas import (
    Artifact,
    AssessmentRequest,
    AssessmentResult,
    CategoryResult,
    Check,
    FailureCode,
    JobStatus,
    Limitations,
    Signals,
    Use,
)
from app.collectors import html, links, pagespeed, security_headers, technology
from app.collectors.pagespeed import PsiResult, Strategy
from app.findings.catalog import rule
from app.findings.model import Finding
from app.findings.scoring import SCORING_VERSION, score
from app.geo.country import country_for
from app.security.safe_http import FetchFailed, SafeHttpClient, SafeResponse
from app.security.url_guard import UrlRejected, normalize_url
from app.settings import Settings
from app.storage.objects import ObjectStorage, StorageError

log = structlog.get_logger()

ASSESSMENT_SECONDS = 120.0
# Status codes that usually mean a firewall or bot protection refused our request,
# not that the website is broken for visitors.
SCANNER_REFUSED = {401, 403, 407, 429}
LONG_REDIRECT_CHAIN = 2

_URL_FAILURE: dict[str, FailureCode] = {
    "URL_INVALID": FailureCode.URL_INVALID,
    "URL_TOO_LONG": FailureCode.URL_INVALID,
    "DNS_NO_ADDRESS": FailureCode.DNS_NO_ADDRESS,
}
# Codes the visitor sees under another name.
_FETCH_FAILURE: dict[str, FailureCode] = {
    # Our own request limit, reported as a time-out so it can be tried again.
    "THROTTLED": FailureCode.TIMEOUT,
    # DNS did not answer: we could not reach the website, but it may well exist.
    "DNS_UNAVAILABLE": FailureCode.UNREACHABLE,
}


class Quota(Protocol):
    """PageSpeedQuota, or a stand-in in tests."""

    async def acquire(self, use: Use) -> bool: ...
    async def record_error(self, code: str) -> None: ...


@dataclass
class Dependencies:
    settings: Settings
    quota: Quota | None = None
    storage: ObjectStorage | None = None
    client_factory: Callable[[], SafeHttpClient] = SafeHttpClient
    now: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))


async def run_assessment(request: AssessmentRequest, deps: Dependencies) -> AssessmentResult:
    started = time.monotonic()
    checks = set(request.checks)
    base: dict[str, Any] = {
        "assessment_id": request.assessment_id,
        "attempt": 1,
        "input_url": request.url,
        "engine_version": __version__,
        "scoring_version": SCORING_VERSION,
    }

    def failed(code: FailureCode, final_url: str | None = None) -> AssessmentResult:
        log.info("assessment failed", failure_code=code.value)
        return AssessmentResult(
            **base,
            status=JobStatus.FAILED,
            failure_code=code,
            final_url=final_url,
            measured_at=deps.now(),
            limitations=Limitations(checked=[], unavailable=sorted(checks)),
        )

    try:
        target = normalize_url(request.url)
    except UrlRejected as error:
        return failed(_URL_FAILURE.get(error.code, FailureCode.URL_BLOCKED))

    try:
        async with deps.client_factory() as client:
            try:
                homepage = await client.get(target.url)
            except UrlRejected as error:
                return failed(_URL_FAILURE.get(error.code, FailureCode.URL_BLOCKED))
            except FetchFailed as error:
                return failed(_FETCH_FAILURE.get(error.code) or FailureCode(error.code))
            if homepage.skipped_body and homepage.status < 300:
                return failed(FailureCode.NOT_HTML, homepage.url)

            remaining = ASSESSMENT_SECONDS - (time.monotonic() - started)
            return await _assess(request, deps, client, homepage, checks, base, remaining)
    except Exception:
        log.exception("assessment pipeline error")
        return failed(FailureCode.INTERNAL_ERROR)


async def _assess(
    request: AssessmentRequest,
    deps: Dependencies,
    client: SafeHttpClient,
    homepage: SafeResponse,
    checks: set[Check],
    base: dict[str, Any],
    remaining: float,
) -> AssessmentResult:
    notes: list[str] = []
    unavailable: set[Check] = set()
    findings: list[Finding] = []

    refused = homepage.status in SCANNER_REFUSED
    homepage_ok = not refused
    error_status = homepage_ok and homepage.status >= 400
    if refused:
        notes.append("scanner_refused")
        unavailable.update(checks & {"html", "links", "technology"})
    if homepage.truncated:
        notes.append("html_truncated")

    text = homepage.text() if homepage_ok else ""
    facts = html.parse_html(text, homepage.url, html_bytes=len(homepage.body))

    if homepage_ok:
        if error_status:
            findings.append(rule("technical.error_status").finding("html", {"status": homepage.status}))
        if not homepage.url.startswith("https://"):
            findings.append(rule("technical.no_https").finding("html", {"final_url": homepage.url}))
        if len(homepage.redirects) > LONG_REDIRECT_CHAIN:
            findings.append(
                rule("technical.redirect_chain").finding(
                    "html",
                    {"redirects": [{"url": hop.url, "status": hop.status} for hop in homepage.redirects]},
                )
            )
        if "html" in checks and not error_status:
            findings.extend(html.findings(facts, x_robots_tag=homepage.headers.get("x-robots-tag")))
        if "technology" in checks:
            findings.extend(technology.findings(technology.detect(homepage.headers, facts, text)))
    if "security_headers" in checks:
        findings.extend(security_headers.findings(homepage.headers, final_url=homepage.url))

    # The slow checks run in parallel, inside what is left of the assessment's time.
    tasks: dict[str, Awaitable[Any]] = {}
    if "pagespeed" in checks:
        for strategy in ("mobile", "desktop"):
            tasks[f"psi_{strategy}"] = _pagespeed(client, deps, homepage.url, strategy, request)
    if "links" in checks and homepage_ok and not error_status:
        tasks["links"] = links.collect(client, facts.same_site_links, skip={homepage.url})
    if homepage.url.startswith("https://") and homepage_ok:
        tasks["https_redirect"] = _redirects_to_https(client, homepage.url)
    results = await _gather_within(tasks, max(1.0, remaining - 2))

    mobile: PsiResult | None = results.get("psi_mobile")
    desktop: PsiResult | None = results.get("psi_desktop")
    if "pagespeed" in checks:
        if mobile is None or not mobile.ok:
            unavailable.add("pagespeed")
            if mobile is not None and mobile.error == "BUDGET_EXHAUSTED":
                notes.append("psi_budget_exhausted")
            if homepage_ok:
                viewport = html.mobile_viewport_finding(facts)
                if viewport and not error_status:
                    findings.append(viewport)
        else:
            findings.extend(pagespeed.findings(mobile))

    if "links" in tasks:
        link_result = results.get("links")
        if link_result is None:
            unavailable.add("links")
        else:
            findings.extend(links.findings(link_result))
            if link_result.found > links.MAX_LINKS or link_result.skipped:
                notes.append("links_partial")
    if results.get("https_redirect") is False:
        findings.append(rule("technical.no_https_redirect").finding("security_headers"))

    scores = score(
        mobile=mobile, homepage_ok=homepage_ok, homepage_error_status=error_status, findings=findings
    )
    artifacts = await _store_raw(
        deps, request.assessment_id, [item for item in (mobile, desktop) if item], notes
    )

    signals = Signals(
        psi_mobile_ms=mobile.elapsed_ms if mobile and mobile.error != "BUDGET_EXHAUSTED" else None,
        psi_desktop_ms=desktop.elapsed_ms if desktop and desktop.error != "BUDGET_EXHAUSTED" else None,
        psi_errors=sorted({item.error for item in (mobile, desktop) if item and item.error}),
        lab_lcp_ms=mobile.lab_lcp_ms if mobile else None,
        field_lcp_ms=mobile.field_lcp_ms if mobile else None,
        field_source=mobile.field_source if mobile else None,
        hosting_country=country_for(homepage.address, deps.settings.dbip_country_path),
        lighthouse_version=mobile.lighthouse_version if mobile else None,
    )
    log.info("assessment scored", overall=scores.overall, partial=scores.is_partial, findings=len(findings))
    return AssessmentResult(
        **base,
        status=JobStatus.SCORED,
        final_url=homepage.url,
        measured_at=deps.now(),
        overall_score=scores.overall,
        is_partial=scores.is_partial,
        categories=[
            CategoryResult(category=item.category, score=item.score, weight=item.weight, status=item.status)
            for item in scores.categories
        ],
        findings=findings,
        limitations=Limitations(
            checked=sorted(checks - unavailable), unavailable=sorted(unavailable), notes=sorted(set(notes))
        ),
        signals=signals,
        artifacts=artifacts,
    )


async def _pagespeed(
    client: SafeHttpClient, deps: Dependencies, url: str, strategy: Strategy, request: AssessmentRequest
) -> PsiResult:
    if deps.quota is not None and not await deps.quota.acquire(request.use):
        return PsiResult(strategy=strategy, error="BUDGET_EXHAUSTED")
    key = deps.settings.pagespeed_api_key
    result = await pagespeed.collect(client, url, strategy, api_key=key.get_secret_value() if key else None)
    if result.error and deps.quota is not None:
        await deps.quota.record_error(result.error)
    return result


async def _redirects_to_https(client: SafeHttpClient, https_url: str) -> bool | None:
    """Whether http:// of the same host redirects to https://. None when it cannot be told."""
    insecure = "http://" + https_url.removeprefix("https://").split("/", 1)[0] + "/"
    try:
        response = await client.get(insecure, accept=(), follow_redirects=False, timeout_seconds=10)
    except (FetchFailed, UrlRejected):
        return None  # port 80 closed is fine: nothing insecure is served
    location = response.headers.get("location", "")
    if response.status in (301, 302, 303, 307, 308):
        # A relative Location stays on http://, so only an absolute https:// target counts.
        return location.startswith("https://")
    return False


async def _gather_within(tasks: dict[str, Awaitable[Any]], seconds: float) -> dict[str, Any]:
    """Runs the tasks together; those not done in `seconds` are cancelled and left out."""
    if not tasks:
        return {}
    running = {name: asyncio.ensure_future(task) for name, task in tasks.items()}
    done, pending = await asyncio.wait(running.values(), timeout=seconds)
    for task in pending:
        task.cancel()
    results: dict[str, Any] = {}
    for name, task in running.items():
        if task in done and not task.cancelled() and task.exception() is None:
            results[name] = task.result()
        elif task in done and task.exception() is not None:
            log.warning("check failed", check=name, error=type(task.exception()).__name__)
    return results


async def _store_raw(
    deps: Dependencies, assessment_id: UUID, results: list[PsiResult], notes: list[str]
) -> list[Artifact]:
    raw_results = [item for item in results if item.raw]
    if not raw_results:
        return []
    if deps.storage is None:
        notes.append("raw_output_not_stored")
        return []
    artifacts: list[Artifact] = []
    for item in raw_results:
        key = f"assessments/{assessment_id}/pagespeed-{item.strategy}.json.gz"
        try:
            stored = await deps.storage.put_gzip_json(key, item.raw or b"")
        except StorageError as error:
            log.warning("raw output not stored", error=str(error))
            notes.append("raw_output_not_stored")
            continue
        artifacts.append(
            Artifact(
                kind=f"pagespeed_{item.strategy}",
                storage_key=stored.key,
                sha256=stored.sha256,
                size_bytes=stored.size_bytes,
                expires_at=stored.expires_at,
            )
        )
    return artifacts
