"""The security_headers collector: response headers of the homepage (reported, never scored).

Only reads headers the website already sends to every visitor; it sends no attack payloads
and tests nothing beyond that (SECURITY.md 4.1).
"""

import re
from collections.abc import Mapping

from app.findings.catalog import rule
from app.findings.model import Finding

SOURCE = "security_headers"
_VERSION = re.compile(r"\d+\.\d+")


def findings(headers: Mapping[str, str], *, final_url: str) -> list[Finding]:
    lower = {key.lower(): value for key, value in headers.items()}
    found: list[Finding] = []
    is_https = final_url.startswith("https://")

    if is_https and "strict-transport-security" not in lower:
        found.append(rule("security.missing_hsts").finding(SOURCE))
    csp = lower.get("content-security-policy", "")
    if not csp:
        found.append(rule("security.missing_csp").finding(SOURCE))
    if lower.get("x-content-type-options", "").strip().lower() != "nosniff":
        found.append(rule("security.missing_content_type_options").finding(SOURCE))
    if "x-frame-options" not in lower and "frame-ancestors" not in csp.lower():
        found.append(rule("security.missing_frame_protection").finding(SOURCE))
    if "referrer-policy" not in lower:
        found.append(rule("security.missing_referrer_policy").finding(SOURCE))

    exposed = {
        name: lower[name][:80]
        for name in ("server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "x-generator")
        if name in lower and _VERSION.search(lower[name])
    }
    if exposed:
        found.append(rule("security.server_version_exposed").finding(SOURCE, {"headers": exposed}))
    return found


def present_headers(headers: Mapping[str, str]) -> dict[str, bool]:
    """Which of the checked headers are present (evidence for the report)."""
    lower = {key.lower() for key in headers}
    names = (
        "strict-transport-security",
        "content-security-policy",
        "x-content-type-options",
        "x-frame-options",
        "referrer-policy",
        "permissions-policy",
    )
    return {name: name in lower for name in names}
