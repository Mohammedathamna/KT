"""The html collector: facts from the homepage HTML (ARCHITECTURE.md 5.3), parsed with selectolax (lexbor).

`parse_html` is a pure function (no network), so it is tested with fixed pages. `findings`
turns the facts into catalog findings.
"""

import json
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlsplit

from selectolax.lexbor import LexborHTMLParser

from app.findings.catalog import rule
from app.findings.model import Finding, Severity

SOURCE = "html"
LARGE_HTML_BYTES = 1_000_000
MAX_LINKS = 200


@dataclass(frozen=True)
class HtmlFacts:
    title: str | None
    meta_description: str | None
    h1_count: int
    lang: str | None
    has_viewport: bool
    canonical: str | None
    robots_noindex: bool
    hreflang_count: int
    has_open_graph: bool
    has_structured_data: bool
    structured_data_types: list[str]
    images: int
    images_without_alt: int
    insecure_resources: list[str]
    same_site_links: list[str]
    """Absolute same-site links (http or https), without fragments, at most MAX_LINKS."""
    html_bytes: int
    generator: str | None
    script_sources: list[str] = field(default_factory=list)


def parse_html(html: str, page_url: str, *, html_bytes: int | None = None) -> HtmlFacts:
    tree = LexborHTMLParser(html)
    page_host = (urlsplit(page_url).hostname or "").lower()

    title_node = tree.css_first("head title") or tree.css_first("title")
    title = _clean(title_node.text()) if title_node else None

    def meta(name: str) -> str | None:
        node = tree.css_first(f'meta[name="{name}" i]')
        return _clean(node.attributes.get("content")) if node else None

    robots = " ".join(filter(None, [meta("robots"), meta("googlebot")])).lower()
    html_node = tree.css_first("html")
    canonical_node = tree.css_first('link[rel="canonical" i]')

    images = tree.css("img")
    images_without_alt = sum(1 for image in images if "alt" not in image.attributes)

    insecure: list[str] = []
    if page_url.startswith("https://"):
        for selector, attribute in (
            ("script[src]", "src"),
            ("img[src]", "src"),
            ('link[rel="stylesheet" i]', "href"),
            ("iframe[src]", "src"),
        ):
            for node in tree.css(selector):
                value = (node.attributes.get(attribute) or "").strip()
                if value.lower().startswith("http://"):
                    insecure.append(value)

    links: list[str] = []
    seen: set[str] = set()
    for node in tree.css("a[href]"):
        href = (node.attributes.get("href") or "").strip()
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:", "whatsapp:", "data:")):
            continue
        absolute = urljoin(page_url, href).split("#", 1)[0]
        parts = urlsplit(absolute)
        if parts.scheme not in ("http", "https") or (parts.hostname or "").lower() != page_host:
            continue
        if absolute not in seen:
            seen.add(absolute)
            links.append(absolute)
        if len(links) >= MAX_LINKS:
            break

    structured_types: list[str] = []
    for node in tree.css('script[type="application/ld+json" i]'):
        structured_types.extend(_json_ld_types(node.text()))
    has_microdata = tree.css_first("[itemscope]") is not None

    generator_node = tree.css_first('meta[name="generator" i]')
    return HtmlFacts(
        title=title or None,
        meta_description=meta("description") or None,
        h1_count=len(tree.css("h1")),
        lang=_clean(html_node.attributes.get("lang")) if html_node else None,
        has_viewport=tree.css_first('meta[name="viewport" i]') is not None,
        canonical=_clean(canonical_node.attributes.get("href")) if canonical_node else None,
        robots_noindex="noindex" in robots,
        hreflang_count=len(tree.css('link[rel="alternate" i][hreflang]')),
        has_open_graph=tree.css_first('meta[property^="og:" i]') is not None,
        has_structured_data=bool(structured_types) or has_microdata,
        structured_data_types=sorted(set(structured_types))[:20],
        images=len(images),
        images_without_alt=images_without_alt,
        insecure_resources=insecure[:20],
        same_site_links=links,
        html_bytes=html_bytes if html_bytes is not None else len(html.encode("utf-8")),
        generator=_clean(generator_node.attributes.get("content")) if generator_node else None,
        script_sources=[(node.attributes.get("src") or "") for node in tree.css("script[src]")][:100],
    )


def findings(facts: HtmlFacts, *, x_robots_tag: str | None = None) -> list[Finding]:
    found: list[Finding] = []
    if not facts.title:
        found.append(rule("seo.missing_title").finding(SOURCE))
    elif not 10 <= len(facts.title) <= 65:
        found.append(
            rule("seo.title_length").finding(SOURCE, {"title": facts.title[:200], "length": len(facts.title)})
        )

    if not facts.meta_description:
        found.append(rule("seo.missing_meta_description").finding(SOURCE))
    elif not 70 <= len(facts.meta_description) <= 160:
        found.append(
            rule("seo.meta_description_length").finding(SOURCE, {"length": len(facts.meta_description)})
        )

    if facts.h1_count == 0:
        found.append(rule("seo.missing_h1").finding(SOURCE))
    elif facts.h1_count > 1:
        found.append(rule("seo.multiple_h1").finding(SOURCE, {"count": facts.h1_count}))

    header_noindex = bool(x_robots_tag and "noindex" in x_robots_tag.lower())
    if facts.robots_noindex or header_noindex:
        found.append(
            rule("seo.noindex").finding(
                SOURCE, {"meta_robots": facts.robots_noindex, "x_robots_tag": header_noindex}
            )
        )
    if not facts.canonical:
        found.append(rule("seo.missing_canonical").finding(SOURCE))
    if not facts.has_open_graph:
        found.append(rule("seo.missing_social_preview").finding(SOURCE))
    if not facts.has_structured_data:
        found.append(rule("seo.missing_structured_data").finding(SOURCE))

    if facts.insecure_resources:
        found.append(
            rule("technical.mixed_content").finding(
                SOURCE, {"count": len(facts.insecure_resources), "examples": facts.insecure_resources[:5]}
            )
        )
    if facts.html_bytes > LARGE_HTML_BYTES:
        found.append(rule("technical.large_html").finding(SOURCE, {"bytes": facts.html_bytes}))
    return found


def mobile_viewport_finding(facts: HtmlFacts) -> Finding | None:
    """Used when PageSpeed is unavailable, so a page without a viewport is still reported."""
    if facts.has_viewport:
        return None
    return rule("mobile.no_viewport").finding(SOURCE, severity=Severity.CRITICAL)


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    return " ".join(value.split()) or None


def _json_ld_types(text: str) -> list[str]:
    try:
        data = json.loads(text)
    except ValueError:
        return []
    found: list[str] = []

    def walk(value: object, depth: int = 0) -> None:
        if depth > 5 or len(found) > 50:
            return
        if isinstance(value, dict):
            kind = value.get("@type")
            if isinstance(kind, str):
                found.append(kind[:60])
            elif isinstance(kind, list):
                found.extend(str(item)[:60] for item in kind if isinstance(item, str))
            for key in ("@graph", "mainEntity", "itemListElement"):
                if key in value:
                    walk(value[key], depth + 1)
        elif isinstance(value, list):
            for item in value[:50]:
                walk(item, depth + 1)

    walk(data)
    return found
