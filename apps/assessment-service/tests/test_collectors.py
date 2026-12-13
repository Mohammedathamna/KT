"""Collectors that need no network: html, security headers, technology, PageSpeed parsing."""

from app.collectors import html, pagespeed, security_headers, technology

GOOD_PAGE = """<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>متجر الورد - توصيل الزهور في الرياض</title>
<meta name="description"
 content="متجر الورد يقدم باقات زهور طازجة مع توصيل في نفس اليوم داخل الرياض، مع خيارات للهدايا والمناسبات.">
<link rel="canonical" href="https://shop.example.com/">
<meta property="og:title" content="متجر الورد">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":"WebSite"}]}</script>
</head><body><h1>زهور طازجة</h1>
<a href="/about">من نحن</a><a href="https://shop.example.com/contact#form">تواصل</a>
<a href="https://other.example.org/">خارجي</a><a href="mailto:a@b.c">بريد</a><a href="#top">أعلى</a>
<img src="/a.jpg" alt="ورد"><img src="/b.jpg">
</body></html>"""


def test_parses_a_complete_page() -> None:
    facts = html.parse_html(GOOD_PAGE, "https://shop.example.com/")
    assert facts.title == "متجر الورد - توصيل الزهور في الرياض"
    assert facts.lang == "ar"
    assert facts.has_viewport
    assert facts.has_open_graph
    assert facts.has_structured_data
    assert facts.structured_data_types == ["Organization", "WebSite"]
    assert facts.same_site_links == ["https://shop.example.com/about", "https://shop.example.com/contact"]
    assert (facts.images, facts.images_without_alt) == (2, 1)
    assert html.findings(facts) == []


def test_reports_missing_basics() -> None:
    page = '<html><head><meta name="robots" content="noindex, nofollow"></head><body><h1>a</h1><h1>b</h1>'
    page += '<img src="http://cdn.example.com/x.png"></body></html>'
    facts = html.parse_html(page, "https://shop.example.com/")
    codes = {finding.code for finding in html.findings(facts)}
    assert codes == {
        "seo.missing_title",
        "seo.missing_meta_description",
        "seo.multiple_h1",
        "seo.noindex",
        "seo.missing_canonical",
        "seo.missing_social_preview",
        "seo.missing_structured_data",
        "technical.mixed_content",
    }
    assert html.mobile_viewport_finding(facts) is not None


def test_noindex_header_is_reported() -> None:
    facts = html.parse_html(GOOD_PAGE, "https://shop.example.com/")
    codes = {finding.code for finding in html.findings(facts, x_robots_tag="noindex")}
    assert codes == {"seo.noindex"}


def test_security_headers() -> None:
    complete = {
        "Strict-Transport-Security": "max-age=63072000",
        "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Server": "nginx",
    }
    assert security_headers.findings(complete, final_url="https://example.com/") == []
    bare = {"Server": "Apache/2.4.41 (Ubuntu)", "X-Powered-By": "PHP/7.4.3"}
    found = security_headers.findings(bare, final_url="https://example.com/")
    assert {f.code for f in found} == {
        "security.missing_hsts",
        "security.missing_csp",
        "security.missing_content_type_options",
        "security.missing_frame_protection",
        "security.missing_referrer_policy",
        "security.server_version_exposed",
    }
    assert all(f.category == "SECURITY" for f in found)


def test_technology_signatures() -> None:
    page = '<html><head><script src="https://cdn.salla.sa/app.js"></script>'
    page += (
        '<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script></head><body></body></html>'
    )
    facts = html.parse_html(page, "https://shop.example.com/")
    detected = technology.detect({"Server": "cloudflare", "CF-RAY": "1"}, facts, page)
    assert {item["name"] for item in detected} == {"Salla", "Google Analytics", "Cloudflare"}
    assert technology.findings(detected)[0].evidence["technologies"] == detected


def psi_response(**overrides: object) -> dict[str, object]:
    audits = {
        "largest-contentful-paint": {"score": 0.2, "numericValue": 5200, "displayValue": "5.2 s"},
        "total-blocking-time": {"score": 0.9, "numericValue": 150},
        "cumulative-layout-shift": {"score": 1, "numericValue": 0.02},
        "server-response-time": {"score": 1, "numericValue": 300},
        "total-byte-weight": {"score": 1, "numericValue": 1_500_000},
        "uses-optimized-images": {"score": 0, "details": {"overallSavingsBytes": 350_000, "items": [{}, {}]}},
        "color-contrast": {"score": 0, "details": {"items": [{}, {}, {}]}},
        "image-alt": {"score": 1},
        "viewport": {"score": 1},
        "target-size": {"score": None},
    }
    data: dict[str, object] = {
        "lighthouseResult": {
            "lighthouseVersion": "13.0.0",
            "categories": {
                "performance": {"score": 0.42},
                "accessibility": {"score": 0.88},
                "seo": {"score": 0.92},
                "best-practices": {"score": None},
            },
            "audits": audits,
        },
        "loadingExperience": {"metrics": {"LARGEST_CONTENTFUL_PAINT_MS": {"percentile": 3100}}},
    }
    data.update(overrides)
    return data


def test_parses_pagespeed_results() -> None:
    result = pagespeed.parse(psi_response(), "mobile")
    assert result.ok
    assert result.scores == {"performance": 42, "accessibility": 88, "seo": 92, "best-practices": None}
    assert (result.lab_lcp_ms, result.field_lcp_ms, result.field_source) == (5200.0, 3100.0, "url")
    codes = {finding.code: finding for finding in pagespeed.findings(result)}
    assert set(codes) == {
        "performance.slow_lcp",
        "performance.unoptimized_images",
        "accessibility.low_contrast",
        "mobile.slow_on_mobile",
    }
    assert codes["performance.slow_lcp"].severity == "HIGH"
    assert codes["accessibility.low_contrast"].evidence["items"] == 3


def test_pagespeed_runtime_error_is_a_target_error() -> None:
    data = psi_response()
    data["lighthouseResult"] = {"runtimeError": {"code": "FAILED_DOCUMENT_REQUEST"}}
    result = pagespeed.parse(data, "mobile")
    assert result.error == "TARGET_ERROR"
    assert pagespeed.findings(result) == []


def test_pagespeed_quota_errors_are_recognized() -> None:
    assert (
        pagespeed._error_for(429, b'{"error":{"message":"Quota exceeded for quota metric per day"}}')
        == "QUOTA"
    )
    assert pagespeed._error_for(429, b"{}") == "RATE_LIMITED"
    assert pagespeed._error_for(500, b"Lighthouse returned error: ERRORED_DOCUMENT_REQUEST") == "TARGET_ERROR"
    assert pagespeed._error_for(403, b"{}") == "API_ERROR"
