"""The technology collector: platforms recognized from public headers and HTML (not scored).

Signatures are simple and documented here, so a result can always be explained.
"""

from collections.abc import Mapping
from dataclasses import dataclass

from app.collectors.html import HtmlFacts
from app.findings.catalog import rule
from app.findings.model import Finding

SOURCE = "technology"


@dataclass(frozen=True)
class Signature:
    name: str
    kind: str
    """platform, framework, server, analytics, cdn, payments"""
    html: tuple[str, ...] = ()
    headers: tuple[tuple[str, str], ...] = ()
    generator: str | None = None


SIGNATURES: tuple[Signature, ...] = (
    Signature("WordPress", "platform", html=("/wp-content/", "/wp-includes/"), generator="wordpress"),
    Signature("WooCommerce", "platform", html=("woocommerce",)),
    Signature("Shopify", "platform", html=("cdn.shopify.com", "Shopify.theme"), headers=(("x-shopid", ""),)),
    Signature("Salla", "platform", html=("cdn.salla.sa", "salla.network", "salla-")),
    Signature("Zid", "platform", html=("zid.store", "zidstatic", "media.zid.store")),
    Signature(
        "Wix", "platform", html=("static.wixstatic.com", "wix.com"), headers=(("x-wix-request-id", ""),)
    ),
    Signature("Squarespace", "platform", html=("static1.squarespace.com",), generator="squarespace"),
    Signature("Magento", "platform", html=("Magento_", "mage/cookies"), generator="magento"),
    Signature("Drupal", "platform", html=("/sites/default/files/",), generator="drupal"),
    Signature("Webflow", "platform", html=("webflow.js", "assets.website-files.com"), generator="webflow"),
    Signature("Next.js", "framework", html=("/_next/static/",), headers=(("x-powered-by", "next.js"),)),
    Signature("Nuxt", "framework", html=("/_nuxt/",)),
    Signature("React", "framework", html=("data-reactroot", "react-dom")),
    Signature("Angular", "framework", html=("ng-version=",)),
    Signature("Laravel", "framework", headers=(("set-cookie", "laravel_session"),)),
    Signature("ASP.NET", "framework", headers=(("x-powered-by", "asp.net"), ("x-aspnet-version", ""))),
    Signature("PHP", "framework", headers=(("x-powered-by", "php"),)),
    Signature("nginx", "server", headers=(("server", "nginx"),)),
    Signature("Apache", "server", headers=(("server", "apache"),)),
    Signature("Microsoft IIS", "server", headers=(("server", "microsoft-iis"),)),
    Signature("LiteSpeed", "server", headers=(("server", "litespeed"),)),
    Signature("Cloudflare", "cdn", headers=(("server", "cloudflare"), ("cf-ray", ""))),
    Signature("Amazon CloudFront", "cdn", headers=(("x-amz-cf-id", ""), ("via", "cloudfront"))),
    Signature("Vercel", "cdn", headers=(("x-vercel-id", ""), ("server", "vercel"))),
    Signature("Netlify", "cdn", headers=(("x-nf-request-id", ""), ("server", "netlify"))),
    Signature("Google Analytics", "analytics", html=("googletagmanager.com/gtag/js", "google-analytics.com")),
    Signature("Google Tag Manager", "analytics", html=("googletagmanager.com/gtm.js",)),
    Signature("Meta Pixel", "analytics", html=("connect.facebook.net", "fbq(")),
    Signature("Snap Pixel", "analytics", html=("sc-static.net/scevent",)),
    Signature("TikTok Pixel", "analytics", html=("analytics.tiktok.com",)),
    Signature("Tap Payments", "payments", html=("tap.company", "goSell")),
    Signature("Moyasar", "payments", html=("moyasar",)),
    Signature("Tabby", "payments", html=("tabby.ai", "checkout.tabby")),
    Signature("Tamara", "payments", html=("tamara.co",)),
)

_SCRIPT_LIMIT = 300_000


def detect(headers: Mapping[str, str], facts: HtmlFacts, html: str) -> list[dict[str, str]]:
    lower_headers = {key.lower(): value.lower() for key, value in headers.items()}
    sample = html[:_SCRIPT_LIMIT]
    sample_lower = sample.lower()
    generator = (facts.generator or "").lower()
    found: list[dict[str, str]] = []
    for signature in SIGNATURES:
        reason = _match(signature, lower_headers, sample, sample_lower, generator)
        if reason:
            found.append({"name": signature.name, "kind": signature.kind, "evidence": reason})
    return found


def _match(
    signature: Signature, headers: dict[str, str], html: str, html_lower: str, generator: str
) -> str | None:
    for name, contains in signature.headers:
        value = headers.get(name)
        if value is not None and contains in value:
            return f"header {name}"
    if signature.generator and signature.generator in generator:
        return "meta generator"
    for marker in signature.html:
        # Markers with capitals (for example "Shopify.theme") are matched exactly.
        haystack = html if any(char.isupper() for char in marker) else html_lower
        if marker in haystack:
            return "page code"
    return None


def findings(detected: list[dict[str, str]]) -> list[Finding]:
    if not detected:
        return []
    return [rule("technology.identified").finding(SOURCE, {"technologies": detected})]
