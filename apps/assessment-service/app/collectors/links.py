"""The links collector: a limited check of same-site links on the homepage (ARCHITECTURE.md 5.3).

At most 50 links, depth 1 (links found on the homepage only), through the safe client and its
limit of 2 requests per second per host. Bodies are not read. A link whose turn did not come in
time, or whose name DNS did not answer for, was not checked: it is left out, never reported as
broken.
"""

import asyncio
from dataclasses import dataclass

from app.findings.catalog import rule
from app.findings.model import Finding, Severity
from app.security.safe_http import FetchFailed, SafeHttpClient
from app.security.url_guard import UrlRejected

SOURCE = "links"
MAX_LINKS = 50
PARALLEL = 4
LINK_TIMEOUT_SECONDS = 10.0
NOT_CHECKED = ("THROTTLED", "DNS_UNAVAILABLE")


@dataclass(frozen=True)
class LinkCheck:
    url: str
    status: int | None
    error: str | None
    """FetchFailed or UrlRejected code when there is no status."""

    @property
    def broken(self) -> bool:
        return (self.status is not None and self.status >= 400) or self.error in (
            "UNREACHABLE",
            "TIMEOUT",
            "DNS_NO_ADDRESS",
        )


@dataclass(frozen=True)
class LinksResult:
    checked: list[LinkCheck]
    found: int
    """How many same-site links the homepage has (only the first MAX_LINKS are checked)."""
    skipped: int = 0
    """Links not checked because too many requests were waiting or DNS did not answer."""

    @property
    def broken(self) -> list[LinkCheck]:
        return [check for check in self.checked if check.broken]


async def collect(client: SafeHttpClient, links: list[str], *, skip: set[str] | None = None) -> LinksResult:
    candidates = [link for link in links if link not in (skip or set())][:MAX_LINKS]
    semaphore = asyncio.Semaphore(PARALLEL)

    async def check(url: str) -> LinkCheck:
        async with semaphore:
            try:
                response = await client.get(url, accept=(), timeout_seconds=LINK_TIMEOUT_SECONDS)
            except FetchFailed as error:
                return LinkCheck(url=url, status=None, error=error.code)
            except UrlRejected as error:
                return LinkCheck(url=url, status=None, error=error.code)
            return LinkCheck(url=url, status=response.status, error=None)

    results = await asyncio.gather(*(check(url) for url in candidates))
    checked = [result for result in results if result.error not in NOT_CHECKED]
    return LinksResult(checked=checked, found=len(links), skipped=len(results) - len(checked))


def findings(result: LinksResult) -> list[Finding]:
    broken = result.broken
    if not broken:
        return []
    severity = Severity.HIGH if len(broken) >= 5 else Severity.MEDIUM
    return [
        rule("technical.broken_links").finding(
            SOURCE,
            {
                "broken": len(broken),
                "checked": len(result.checked),
                "examples": [
                    {"url": item.url, "status": item.status, "error": item.error} for item in broken[:10]
                ],
            },
            severity=severity,
        )
    ]
